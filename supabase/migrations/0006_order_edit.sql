-- Staff edits to an order. Orders have no direct UPDATE policy; every change goes through a checked function.
-- Delivery details can only change before the order is Approved (PRD section 8). Internal notes any time.
create or replace function public.staff_update_order(
  p_order uuid,
  p_internal_notes text default null,
  p_customer_name text default null,
  p_phone text default null,
  p_address text default null,
  p_notes text default null
) returns void language plpgsql security definer set search_path = public as $$
declare o orders%rowtype;
begin
  if not has_perm('orders.manage') then raise exception 'forbidden'; end if;
  select * into o from orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;

  if p_internal_notes is not null then
    update orders set internal_notes = left(p_internal_notes, 2000) where id = p_order;
  end if;

  if p_customer_name is not null or p_phone is not null or p_address is not null or p_notes is not null then
    if o.status not in ('pending', 'slip_uploaded') then raise exception 'order_locked'; end if;
    update orders
       set customer_name = coalesce(left(p_customer_name, 100), customer_name),
           phone = coalesce(left(p_phone, 30), phone),
           address = coalesce(left(p_address, 300), address),
           notes = coalesce(left(p_notes, 500), notes)
     where id = p_order;
  end if;

  insert into audit_log (actor, actor_email, action, entity, entity_id, details)
  values (auth.uid(), coalesce((select email from staff_profiles where user_id = auth.uid()), ''),
          'order.edit', 'order', o.order_no, jsonb_build_object('fields',
            (select jsonb_agg(f) from unnest(array[
               case when p_internal_notes is not null then 'internal_notes' end,
               case when p_customer_name is not null then 'customer_name' end,
               case when p_phone is not null then 'phone' end,
               case when p_address is not null then 'address' end,
               case when p_notes is not null then 'notes' end]) f where f is not null)));
end;
$$;
revoke all on function public.staff_update_order(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.staff_update_order(uuid, text, text, text, text, text) to authenticated;
