alter table public.orders
  add column if not exists customer_id uuid references auth.users(id) on delete set null;

create index if not exists orders_customer_id_created_at_idx
  on public.orders(customer_id, created_at desc);

drop policy if exists "customers read own orders" on public.orders;
create policy "customers read own orders" on public.orders
  for select to authenticated
  using (customer_id = auth.uid());

drop policy if exists "customers read own order items" on public.order_items;
create policy "customers read own order items" on public.order_items
  for select to authenticated
  using (
    exists (
      select 1
      from public.orders
      where orders.id = order_items.order_id
        and orders.customer_id = auth.uid()
    )
  );

create or replace function public.place_order_for_customer(
  p_customer_id uuid,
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
  v_result jsonb;
begin
  if p_customer_id is null or not exists (
    select 1 from auth.users where id = p_customer_id
  ) then
    raise exception 'A valid customer account is required';
  end if;

  v_result := public.place_order(
    p_restaurant_id,
    p_name,
    p_phone,
    p_address,
    p_area,
    p_notes,
    p_items,
    p_delivery_latitude,
    p_delivery_longitude,
    p_delivery_distance_km,
    p_delivery_fee
  );

  update public.orders
  set customer_id = p_customer_id
  where order_number = (v_result ->> 'orderNumber')
    and customer_id is null;

  if not found then
    raise exception 'Could not associate the order with its customer';
  end if;

  return v_result;
end
$$;

revoke all on function public.place_order_for_customer(
  uuid, uuid, text, text, text, text, text, jsonb,
  double precision, double precision, numeric, numeric
) from public, anon, authenticated;
grant execute on function public.place_order_for_customer(
  uuid, uuid, text, text, text, text, text, jsonb,
  double precision, double precision, numeric, numeric
) to service_role;

notify pgrst, 'reload schema';
