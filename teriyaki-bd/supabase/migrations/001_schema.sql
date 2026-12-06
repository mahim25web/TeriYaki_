-- TERIYAKI BD schema, RLS, order RPC, storage
create extension if not exists pgcrypto;

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'staff' check (role in ('admin','staff')),
  created_at timestamptz not null default now()
);

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('admin','staff'));
$$;

create table menu_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  sort_order int not null default 0
);

create table menu_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  price numeric(10,2) not null check (price >= 0),
  category_id uuid not null references menu_categories(id) on delete restrict,
  image_url text,                       -- null = "Photo Coming Soon"
  is_popular boolean not null default false,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on menu_items(category_id);
create index on menu_items(is_popular) where is_popular;

create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger menu_items_touch before update on menu_items
  for each row execute function touch_updated_at();

create sequence order_seq start 1001;

create table orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('TBD-' || nextval('order_seq')),
  customer_name text not null check (length(customer_name) between 2 and 100),
  phone text not null check (phone ~ '^(\+?88)?01[3-9][0-9]{8}$'),
  delivery_address text not null check (length(delivery_address) between 5 and 400),
  area text not null,
  order_notes text,
  subtotal numeric(10,2) not null check (subtotal >= 0),
  delivery_charge numeric(10,2) not null check (delivery_charge >= 0),
  total numeric(10,2) not null check (total >= 0),
  payment_method text not null default 'COD' check (payment_method = 'COD'),
  payment_status text not null default 'Unpaid' check (payment_status in ('Unpaid','Paid')),
  order_status text not null default 'Pending' check (order_status in
    ('Pending','Confirmed','Preparing','Ready','Out for Delivery','Delivered','Cancelled')),
  created_at timestamptz not null default now()
);
create index on orders(created_at desc);
create index on orders(order_status);
create index on orders(phone);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  menu_item_id uuid references menu_items(id) on delete set null,
  item_name text not null,              -- snapshot
  unit_price numeric(10,2) not null,    -- snapshot
  quantity int not null check (quantity between 1 and 50),
  line_total numeric(10,2) not null
);
create index on order_items(order_id);

create table reservations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  party_size int not null check (party_size between 1 and 30),
  reservation_date date not null,
  reservation_time time not null,
  notes text,
  status text not null default 'Pending' check (status in ('Pending','Confirmed','Rejected','Cancelled')),
  created_at timestamptz not null default now()
);

create table restaurant_settings (
  id int primary key default 1 check (id = 1),
  name text not null default 'TERIYAKI BD',
  phone text not null default '01875-558555',
  address text not null default '3rd Floor, House-42, Road-2, Satmasjid Road, Dhaka 1209, Bangladesh',
  opening_hours text not null default '12:00 PM–11:00 PM',
  delivery_charge numeric(10,2) not null default 100 check (delivery_charge >= 0),
  min_order numeric(10,2) not null default 0 check (min_order >= 0),
  social_links jsonb not null default '{}'::jsonb,
  homepage_content jsonb not null default '{}'::jsonb
);
insert into restaurant_settings (id) values (1);

-- RLS
alter table profiles enable row level security;
alter table menu_categories enable row level security;
alter table menu_items enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table reservations enable row level security;
alter table restaurant_settings enable row level security;

create policy "own profile" on profiles for select using (id = auth.uid() or is_admin());
create policy "cats public read" on menu_categories for select using (true);
create policy "cats admin write" on menu_categories for all using (is_admin()) with check (is_admin());
create policy "items public read" on menu_items for select using (is_available or is_admin());
create policy "items admin write" on menu_items for all using (is_admin()) with check (is_admin());
create policy "settings public read" on restaurant_settings for select using (true);
create policy "settings admin write" on restaurant_settings for update using (is_admin()) with check (is_admin());
create policy "orders admin all" on orders for all using (is_admin()) with check (is_admin());
create policy "order_items admin all" on order_items for all using (is_admin()) with check (is_admin());
create policy "reservations public insert" on reservations for insert
  with check (status = 'Pending');
create policy "reservations admin all" on reservations for all using (is_admin()) with check (is_admin());
-- No public insert on orders: customers go through place_order() only.

-- Secure order placement: prices recomputed server-side from menu_items.
create or replace function place_order(
  p_name text, p_phone text, p_address text, p_area text, p_notes text, p_items jsonb
) returns text language plpgsql security definer set search_path = public as $$
declare
  v_fee numeric; v_min numeric; v_sub numeric; v_id uuid; v_no text; v_expected int; v_found int;
begin
  select delivery_charge, min_order into v_fee, v_min from restaurant_settings where id = 1;
  select count(*) into v_expected from jsonb_to_recordset(p_items) as x(id uuid, qty int);
  select count(*), coalesce(sum(m.price * x.qty), 0) into v_found, v_sub
    from jsonb_to_recordset(p_items) as x(id uuid, qty int)
    join menu_items m on m.id = x.id and m.is_available
    where x.qty between 1 and 50;
  if v_expected = 0 or v_found <> v_expected then raise exception 'Invalid or unavailable items'; end if;
  if v_sub < v_min then raise exception 'Minimum order amount not met'; end if;

  insert into orders (customer_name, phone, delivery_address, area, order_notes, subtotal, delivery_charge, total)
  values (p_name, p_phone, p_address, p_area, nullif(p_notes, ''), v_sub, v_fee, v_sub + v_fee)
  returning id, order_number into v_id, v_no;

  insert into order_items (order_id, menu_item_id, item_name, unit_price, quantity, line_total)
  select v_id, m.id, m.name, m.price, x.qty, m.price * x.qty
    from jsonb_to_recordset(p_items) as x(id uuid, qty int) join menu_items m on m.id = x.id;
  return v_no;
end $$;
revoke all on function place_order from public;
grant execute on function place_order to anon, authenticated;

-- Storage: public-read bucket, admin-only writes
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-images', 'menu-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy "menu images public read" on storage.objects for select using (bucket_id = 'menu-images');
create policy "menu images admin insert" on storage.objects for insert with check (bucket_id = 'menu-images' and is_admin());
create policy "menu images admin update" on storage.objects for update using (bucket_id = 'menu-images' and is_admin());
create policy "menu images admin delete" on storage.objects for delete using (bucket_id = 'menu-images' and is_admin());
