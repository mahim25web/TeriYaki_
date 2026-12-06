create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null default '',
  phone text not null default '',
  latitude double precision,
  longitude double precision,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint restaurants_coordinates_valid check (
    (latitude is null and longitude is null) or
    (latitude is not null and longitude is not null and latitude between -90 and 90 and longitude between -180 and 180)
  )
);

insert into public.restaurants (id, name, address, phone)
values (
  '00000000-0000-4000-8000-000000000001',
  'TERIYAKI BD',
  '3rd Floor, House-42, Road-2, Satmasjid Road, Dhaka 1209, Bangladesh',
  '01875-558555'
)
on conflict (id) do nothing;

update public.restaurants r
set name = s.name, address = s.address, phone = s.phone
from public.restaurant_settings s
where s.id = 1 and r.id = '00000000-0000-4000-8000-000000000001';

alter table public.menu_items add column if not exists restaurant_id uuid;
update public.menu_items
set restaurant_id = '00000000-0000-4000-8000-000000000001'
where restaurant_id is null;
alter table public.menu_items alter column restaurant_id set not null;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'menu_items_restaurant_id_fkey') then
    alter table public.menu_items
      add constraint menu_items_restaurant_id_fkey
      foreign key (restaurant_id) references public.restaurants(id) on delete restrict;
  end if;
end $$;
create index if not exists menu_items_restaurant_id_idx on public.menu_items(restaurant_id);

alter table public.orders add column if not exists restaurant_id uuid;
update public.orders
set restaurant_id = '00000000-0000-4000-8000-000000000001'
where restaurant_id is null;
alter table public.orders alter column restaurant_id set not null;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'orders_restaurant_id_fkey') then
    alter table public.orders
      add constraint orders_restaurant_id_fkey
      foreign key (restaurant_id) references public.restaurants(id) on delete restrict;
  end if;
end $$;

alter table public.orders add column if not exists delivery_latitude double precision;
alter table public.orders add column if not exists delivery_longitude double precision;
alter table public.orders add column if not exists delivery_distance_km numeric(10,6);
alter table public.orders add column if not exists delivery_fee numeric(10,2);
update public.orders set delivery_fee = delivery_charge where delivery_fee is null;
alter table public.orders alter column delivery_fee set not null;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'orders_delivery_coordinates_valid') then
    alter table public.orders add constraint orders_delivery_coordinates_valid check (
      (delivery_latitude is null and delivery_longitude is null) or
      (delivery_latitude is not null and delivery_longitude is not null and delivery_latitude between -90 and 90 and delivery_longitude between -180 and 180)
    );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'orders_delivery_distance_nonnegative') then
    alter table public.orders add constraint orders_delivery_distance_nonnegative check (delivery_distance_km is null or delivery_distance_km >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'orders_delivery_fee_nonnegative') then
    alter table public.orders add constraint orders_delivery_fee_nonnegative check (delivery_fee >= 0);
  end if;
end $$;

create table if not exists public.delivery_settings (
  id integer primary key default 1 check (id = 1),
  price_per_km numeric(10,2) not null default 15 check (price_per_km >= 0),
  minimum_fee numeric(10,2) not null default 30 check (minimum_fee >= 0),
  maximum_distance_km numeric(6,2) not null default 15 check (maximum_distance_km > 0),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.delivery_settings (id) values (1) on conflict (id) do nothing;

drop trigger if exists restaurants_touch on public.restaurants;
create trigger restaurants_touch before update on public.restaurants
  for each row execute function public.touch_updated_at();
drop trigger if exists delivery_settings_touch on public.delivery_settings;
create trigger delivery_settings_touch before update on public.delivery_settings
  for each row execute function public.touch_updated_at();

alter table public.restaurants enable row level security;
alter table public.delivery_settings enable row level security;
drop policy if exists "restaurants public read" on public.restaurants;
create policy "restaurants public read" on public.restaurants for select using (true);
drop policy if exists "restaurants admin update" on public.restaurants;
create policy "restaurants admin update" on public.restaurants for update to authenticated using (is_admin()) with check (is_admin());
drop policy if exists "delivery settings public read" on public.delivery_settings;
create policy "delivery settings public read" on public.delivery_settings for select using (true);
drop policy if exists "delivery settings admin update" on public.delivery_settings;
create policy "delivery settings admin update" on public.delivery_settings for update to authenticated using (is_admin()) with check (is_admin());

grant select on table public.restaurants, public.delivery_settings to anon, authenticated;
grant update on table public.restaurants, public.delivery_settings to authenticated;
grant select on table public.restaurants, public.delivery_settings, public.restaurant_settings to service_role;
grant usage on schema public to service_role;

drop function if exists public.place_order(text, text, text, text, text, jsonb);
drop function if exists public.place_order(uuid, text, text, text, text, text, jsonb, double precision, double precision, numeric, numeric);

create function public.place_order(
  p_restaurant_id uuid,
  p_name text,
  p_phone text,
  p_address text,
  p_area text,
  p_notes text,
  p_items jsonb,
  p_delivery_latitude double precision,
  p_delivery_longitude double precision,
  p_delivery_distance_km numeric,
  p_delivery_fee numeric
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_min numeric;
  v_flat_fee numeric;
  v_price_per_km numeric;
  v_minimum_fee numeric;
  v_maximum_distance numeric;
  v_distance_active boolean;
  v_delivery_latitude double precision := p_delivery_latitude;
  v_delivery_longitude double precision := p_delivery_longitude;
  v_delivery_distance_km numeric := p_delivery_distance_km;
  v_sub numeric;
  v_id uuid;
  v_no text;
  v_expected int;
  v_found int;
  v_expected_fee numeric;
  v_lines jsonb;
begin
  if not exists (select 1 from restaurants where id = p_restaurant_id) then
    raise exception 'Restaurant is unavailable';
  end if;
  if p_delivery_fee is null or p_delivery_fee < 0 then
    raise exception 'Invalid delivery fee';
  end if;

  select min_order, delivery_charge into v_min, v_flat_fee
  from restaurant_settings where id = 1;
  select is_active, price_per_km, minimum_fee, maximum_distance_km
  into v_distance_active, v_price_per_km, v_minimum_fee, v_maximum_distance
  from delivery_settings where id = 1;

  if v_distance_active then
    if v_delivery_latitude is null or v_delivery_longitude is null or v_delivery_distance_km is null then
      raise exception 'Delivery coordinates are required';
    end if;
    if v_delivery_latitude not between -90 and 90 or v_delivery_longitude not between -180 and 180 then
      raise exception 'Invalid delivery coordinates';
    end if;
    if v_delivery_distance_km < 0 or v_delivery_distance_km > v_maximum_distance then
      raise exception 'Delivery location is outside the delivery range';
    end if;
    v_expected_fee := greatest(v_minimum_fee, ceil(v_delivery_distance_km * v_price_per_km));
  else
    v_expected_fee := v_flat_fee;
    v_delivery_latitude := null;
    v_delivery_longitude := null;
    v_delivery_distance_km := null;
  end if;
  if p_delivery_fee is distinct from v_expected_fee then
    raise exception 'Delivery fee changed. Please recalculate and try again';
  end if;

  select count(*) into v_expected from jsonb_to_recordset(p_items) as x(id uuid, qty int);
  if v_expected = 0 then raise exception 'Cart is empty'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as x(id uuid, qty int)
    group by x.id having count(*) > 1
  ) then raise exception 'Duplicate cart items'; end if;
  select count(*), coalesce(sum(m.price * x.qty), 0) into v_found, v_sub
  from jsonb_to_recordset(p_items) as x(id uuid, qty int)
  join menu_items m on m.id = x.id and m.restaurant_id = p_restaurant_id and m.is_available
  where x.qty between 1 and 50;
  if v_found <> v_expected then raise exception 'Invalid or unavailable items'; end if;
  if v_sub < v_min then raise exception 'Minimum order amount not met'; end if;

  insert into orders (
    restaurant_id, customer_name, phone, delivery_address, area, order_notes,
    subtotal, delivery_charge, delivery_fee, delivery_latitude, delivery_longitude,
    delivery_distance_km, total
  )
  values (
    p_restaurant_id, p_name, p_phone, p_address, p_area, nullif(p_notes, ''),
    v_sub, p_delivery_fee, p_delivery_fee, v_delivery_latitude, v_delivery_longitude,
    v_delivery_distance_km, v_sub + p_delivery_fee
  )
  returning id, order_number into v_id, v_no;

  insert into order_items (order_id, menu_item_id, item_name, unit_price, quantity, line_total)
  select v_id, m.id, m.name, m.price, x.qty, m.price * x.qty
  from jsonb_to_recordset(p_items) as x(id uuid, qty int)
  join menu_items m on m.id = x.id and m.restaurant_id = p_restaurant_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', menu_item_id, 'name', item_name, 'price', unit_price, 'qty', quantity, 'lineTotal', line_total
  )), '[]'::jsonb) into v_lines
  from order_items where order_id = v_id;

  return jsonb_build_object(
    'orderNumber', v_no,
    'items', v_lines,
    'subtotal', v_sub,
    'deliveryFee', p_delivery_fee,
    'deliveryDistanceKm', v_delivery_distance_km,
    'total', v_sub + p_delivery_fee
  );
end
$$;

revoke all on function public.place_order(uuid, text, text, text, text, text, jsonb, double precision, double precision, numeric, numeric) from public, anon, authenticated;
grant execute on function public.place_order(uuid, text, text, text, text, text, jsonb, double precision, double precision, numeric, numeric) to service_role;

notify pgrst, 'reload schema';
