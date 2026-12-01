-- Security-critical logic lives here so it holds even if application code has a bug.

-- True only for an active staff member whose role has the permission AND whose
-- session passed two-factor authentication (aal2).
create or replace function public.has_perm(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from staff_profiles s
    join role_permissions rp on rp.role = s.role
    where s.user_id = auth.uid() and s.active and rp.permission = p
  ) and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

-- Never let the last active Super Admin be demoted, deactivated or deleted.
create or replace function public.guard_last_super_admin() returns trigger
language plpgsql as $$
begin
  if old.role = 'super_admin' and old.active
     and (tg_op = 'DELETE' or new.role <> 'super_admin' or not new.active) then
    if (select count(*) from public.staff_profiles
         where role = 'super_admin' and active and user_id <> old.user_id) = 0 then
      raise exception 'last_super_admin';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
create trigger staff_guard_last_super_admin
  before update or delete on public.staff_profiles
  for each row execute function public.guard_last_super_admin();

-- ---------- audit ----------
create or replace function public.write_audit(p_action text, p_entity text, p_entity_id text, p_details jsonb, p_ip text default '')
returns void language plpgsql security definer set search_path = public as $$
declare v_email text;
begin
  select email into v_email from staff_profiles where user_id = auth.uid() and active;
  if v_email is null or coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then raise exception 'forbidden'; end if;
  insert into audit_log (actor, actor_email, action, entity, entity_id, details, ip)
  values (auth.uid(), v_email, p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb), coalesce(p_ip, ''));
end;
$$;

-- ---------- rate limiting (service role only) ----------
create or replace function public.rate_limit_hit(p_key text, p_max integer, p_window integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window) * p_window);
  c integer;
begin
  insert into rate_limits (key, window_start, hits) values (p_key, w, 1)
  on conflict (key, window_start) do update set hits = rate_limits.hits + 1
  returning hits into c;
  if random() < 0.01 then
    delete from rate_limits where window_start < now() - interval '1 day';
  end if;
  return c <= p_max;
end;
$$;

-- ---------- placing an order (service role only) ----------
-- p: { idempotency_key, tracking_token_hash, user_id?, name, phone, email, lang,
--      zone_id, address, notes, items: [{variant_id, qty}] }
create or replace function public.place_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_existing orders%rowtype;
  v_settings shop_settings%rowtype;
  v_zone delivery_zones%rowtype;
  v_item jsonb;
  v_var record;
  v_qty integer;
  v_subtotal integer := 0;
  v_fee integer;
  v_gst integer := 0;
  v_total integer;
  v_order_id uuid;
  v_order_no text;
  v_open integer;
  v_phone text := p ->> 'phone';
  v_email text := lower(p ->> 'email');
begin
  select * into v_existing from orders where idempotency_key = p ->> 'idempotency_key';
  if found then
    return jsonb_build_object('order_id', v_existing.id, 'order_no', v_existing.order_no, 'duplicate', true);
  end if;

  select count(*) into v_open from orders
   where status = 'pending' and (phone = v_phone or lower(email) = v_email);
  if v_open >= 3 then raise exception 'too_many_open_orders'; end if;

  select * into v_settings from shop_settings where id = 1;
  select * into v_zone from delivery_zones where id = (p ->> 'zone_id')::uuid and active;
  if not found then raise exception 'invalid_zone'; end if;
  v_fee := v_zone.fee_laari;

  insert into orders (customer_user_id, customer_name, phone, email, lang, zone_id, atoll, island, address, notes,
                      tracking_token_hash, idempotency_key, payment_due_at, gst_rate_bps, prices_include_gst)
  values (nullif(p ->> 'user_id', '')::uuid, p ->> 'name', v_phone, v_email, coalesce(p ->> 'lang', 'en'),
          v_zone.id, v_zone.atoll, v_zone.island, p ->> 'address', coalesce(p ->> 'notes', ''),
          p ->> 'tracking_token_hash', p ->> 'idempotency_key',
          now() + make_interval(hours => v_settings.payment_window_hours),
          v_settings.gst_rate_bps, v_settings.prices_include_gst)
  returning id, order_no into v_order_id, v_order_no;

  -- Lock variants in a stable order to avoid deadlocks between concurrent buyers.
  for v_item in
    select t.value from jsonb_array_elements(p -> 'items') as t(value) order by t.value ->> 'variant_id'
  loop
    v_qty := (v_item ->> 'qty')::integer;
    if v_qty is null or v_qty < 1 or v_qty > 99 then raise exception 'invalid_qty'; end if;
    select v.id, v.sku, v.options, v.price_laari, v.active, v.stock, v.reserved,
           pr.status as pstatus, pr.name_en, pr.name_dv
      into v_var
      from variants v join products pr on pr.id = v.product_id
     where v.id = (v_item ->> 'variant_id')::uuid
       for update of v;
    if not found or not v_var.active or v_var.pstatus <> 'active' then
      raise exception 'unavailable_item';
    end if;
    if v_var.stock - v_var.reserved < v_qty then
      raise exception 'insufficient_stock:%', v_var.sku;
    end if;

    insert into order_items (order_id, variant_id, name_en, name_dv, sku, options, unit_price_laari, qty)
    values (v_order_id, v_var.id, v_var.name_en, v_var.name_dv, v_var.sku, v_var.options, v_var.price_laari, v_qty);

    update variants set reserved = reserved + v_qty where id = v_var.id;
    insert into stock_movements (variant_id, kind, delta, reason, order_id)
    values (v_var.id, 'reserve', v_qty, 'order placed', v_order_id);

    v_subtotal := v_subtotal + v_var.price_laari * v_qty;
  end loop;

  if v_settings.gst_rate_bps = 0 then
    v_gst := 0; v_total := v_subtotal + v_fee;
  elsif v_settings.prices_include_gst then
    v_gst := round((v_subtotal + v_fee)::numeric * v_settings.gst_rate_bps / (10000 + v_settings.gst_rate_bps));
    v_total := v_subtotal + v_fee;
  else
    v_gst := round((v_subtotal + v_fee)::numeric * v_settings.gst_rate_bps / 10000);
    v_total := v_subtotal + v_fee + v_gst;
  end if;

  update orders set subtotal_laari = v_subtotal, delivery_fee_laari = v_fee, gst_laari = v_gst, total_laari = v_total
   where id = v_order_id;

  insert into order_status_history (order_id, from_status, to_status, actor_label, note)
  values (v_order_id, null, 'pending', 'customer', 'Order placed');

  return jsonb_build_object('order_id', v_order_id, 'order_no', v_order_no, 'duplicate', false);
end;
$$;

-- ---------- status transitions ----------
create or replace function public._apply_transition(p_order uuid, p_to order_status, p_note text, p_actor uuid, p_label text)
returns void language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  it record;
  ok boolean;
  v_window integer;
begin
  select * into o from orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;

  ok := (o.status = 'pending' and p_to in ('slip_uploaded', 'rejected'))
     or (o.status = 'slip_uploaded' and p_to in ('approved', 'pending', 'rejected'))
     or (o.status = 'approved' and p_to in ('delivered', 'rejected'));
  if not ok then raise exception 'invalid_transition:%->%', o.status, p_to; end if;

  if (p_to = 'rejected' or (o.status = 'slip_uploaded' and p_to = 'pending'))
     and coalesce(trim(p_note), '') = '' then
    raise exception 'note_required';
  end if;

  if p_to = 'rejected' then
    for it in select variant_id, qty from order_items where order_id = o.id and variant_id is not null order by variant_id loop
      update variants set reserved = reserved - it.qty where id = it.variant_id;
      insert into stock_movements (variant_id, kind, delta, reason, order_id, actor)
      values (it.variant_id, 'release', -it.qty, 'order rejected', o.id, p_actor);
    end loop;
  elsif p_to = 'delivered' then
    for it in select variant_id, qty from order_items where order_id = o.id and variant_id is not null order by variant_id loop
      update variants set stock = stock - it.qty, reserved = reserved - it.qty where id = it.variant_id;
      insert into stock_movements (variant_id, kind, delta, reason, order_id, actor)
      values (it.variant_id, 'deliver', -it.qty, 'order delivered', o.id, p_actor);
    end loop;
  end if;

  select payment_window_hours into v_window from shop_settings where id = 1;
  update orders
     set status = p_to,
         rejection_reason = case when p_to = 'rejected' then p_note else rejection_reason end,
         payment_due_at = case when p_to = 'pending' then now() + make_interval(hours => v_window) else payment_due_at end
   where id = o.id;

  insert into order_status_history (order_id, from_status, to_status, actor, actor_label, note)
  values (o.id, o.status, p_to, p_actor, coalesce(p_label, ''), coalesce(p_note, ''));

  if p_actor is not null then
    insert into audit_log (actor, actor_email, action, entity, entity_id, details)
    values (p_actor, coalesce(p_label, ''), 'order.status', 'order', o.order_no,
            jsonb_build_object('from', o.status, 'to', p_to, 'note', coalesce(p_note, '')));
  end if;
end;
$$;

-- Staff entry point (called with the staff member's own session).
create or replace function public.staff_set_order_status(p_order uuid, p_to order_status, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if not has_perm('orders.manage') then raise exception 'forbidden'; end if;
  if p_to = 'slip_uploaded' then raise exception 'forbidden'; end if;
  perform _apply_transition(p_order, p_to, p_note, auth.uid(),
    (select email from staff_profiles where user_id = auth.uid()));
end;
$$;

-- Customer slip upload (service role only; the server verifies ownership first).
create or replace function public.customer_attach_slip(p_order uuid, p_path text, p_sha text, p_size integer, p_mime text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  v_dup uuid;
begin
  select * into o from orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.status not in ('pending', 'slip_uploaded') then raise exception 'order_closed'; end if;
  if (select count(*) from order_slips where order_id = o.id) >= 10
     or (select count(*) from order_slips s where s.order_id = o.id
          and s.created_at > coalesce((select max(h.created_at) from order_status_history h
                                        where h.order_id = o.id and h.to_status = 'pending'), '-infinity'::timestamptz)) >= 3
  then raise exception 'too_many_slips'; end if;

  select order_id into v_dup from order_slips where sha256 = p_sha and order_id <> o.id limit 1;
  insert into order_slips (order_id, path, sha256, size_bytes, mime, duplicate_of_order)
  values (o.id, p_path, p_sha, p_size, p_mime, v_dup);

  if o.status = 'pending' then
    perform _apply_transition(o.id, 'slip_uploaded', 'Slip uploaded by customer', null, 'customer');
  end if;
  return jsonb_build_object('duplicate', v_dup is not null);
end;
$$;

-- Cron: reject unpaid orders whose payment window has passed and release their stock.
create or replace function public.expire_unpaid_orders() returns integer
language plpgsql security definer set search_path = public as $$
declare r record; n integer := 0;
begin
  for r in select id from orders where status = 'pending' and payment_due_at < now() loop
    perform _apply_transition(r.id, 'rejected', 'Expired: no payment slip received in time', null, 'system');
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Used by scripts/purge-slips.mjs (service role): slips past the retention period.
create or replace function public.slips_due_for_purge() returns table (id uuid, path text)
language sql stable security definer set search_path = public as $$
  select s.id, s.path
    from order_slips s join orders o on o.id = s.order_id
   where o.status in ('delivered', 'rejected')
     and o.updated_at < now() - make_interval(months => (select slip_retention_months from shop_settings where id = 1));
$$;

-- ---------- admin helpers (staff session, permission checked inside) ----------
create or replace function public.admin_adjust_stock(p_variant uuid, p_delta integer, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not has_perm('products.manage') then raise exception 'forbidden'; end if;
  update variants set stock = stock + p_delta where id = p_variant;
  if not found then raise exception 'variant_not_found'; end if;
  insert into stock_movements (variant_id, kind, delta, reason, actor)
  values (p_variant, 'adjust', p_delta, coalesce(p_reason, ''), auth.uid());
  insert into audit_log (actor, actor_email, action, entity, entity_id, details)
  values (auth.uid(), coalesce((select email from staff_profiles where user_id = auth.uid()), ''),
          'stock.adjust', 'variant', p_variant::text, jsonb_build_object('delta', p_delta, 'reason', coalesce(p_reason, '')));
end;
$$;

create or replace function public.dashboard_stats(p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not has_perm('dashboard.view') then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'revenue_laari', coalesce((select sum(total_laari) from orders
        where status in ('approved', 'delivered') and created_at >= p_from and created_at < p_to), 0),
    'delivered_revenue_laari', coalesce((select sum(total_laari) from orders
        where status = 'delivered' and created_at >= p_from and created_at < p_to), 0),
    'aov_laari', coalesce((select round(avg(total_laari)) from orders
        where status in ('approved', 'delivered') and created_at >= p_from and created_at < p_to), 0),
    'awaiting_review', (select count(*) from orders where status = 'slip_uploaded'),
    'orders_by_status', (select coalesce(jsonb_object_agg(status, c), '{}'::jsonb)
        from (select status::text as status, count(*) c from orders where created_at >= p_from and created_at < p_to group by status) s),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'revenue_laari', rev, 'orders', cnt) order by d), '[]'::jsonb)
        from (select (created_at at time zone 'Indian/Maldives')::date d,
                     sum(case when status in ('approved', 'delivered') then total_laari else 0 end) rev,
                     count(*) cnt
                from orders where created_at >= p_from and created_at < p_to group by 1) x),
    'top_products', (select coalesce(jsonb_agg(t), '[]'::jsonb)
        from (select oi.name_en as name, sum(oi.qty) as units, sum(oi.qty * oi.unit_price_laari) as revenue_laari
                from order_items oi join orders o on o.id = oi.order_id
               where o.status in ('approved', 'delivered') and o.created_at >= p_from and o.created_at < p_to
               group by oi.name_en order by units desc limit 10) t)
  );
end;
$$;

-- ---------- storefront search (security invoker: respects RLS, so only active products) ----------
create or replace function public.search_products(
  p_q text default null, p_category uuid default null, p_min integer default null, p_max integer default null,
  p_in_stock boolean default false, p_opt_name text default null, p_opt_value text default null,
  p_sort text default 'newest', p_limit integer default 24, p_offset integer default 0)
returns table (id uuid, slug text, name_en text, name_dv text, category_id uuid, min_price integer, max_price integer,
               available integer, cover_800 text, cover_400 text, total_count bigint)
language sql stable security invoker set search_path = public, extensions as $$
  with base as (
    select p.id, p.slug, p.name_en, p.name_dv, p.category_id, p.created_at,
           min(v.price_laari) as min_price, max(v.price_laari) as max_price,
           coalesce(sum(v.stock - v.reserved), 0)::integer as available
      from products p
      join variants v on v.product_id = p.id and v.active
     where p.status = 'active'
       and (p_category is null or p.category_id = p_category
            or p.category_id in (select c.id from categories c where c.parent_id = p_category))
       and (coalesce(p_q, '') = ''
            or p.search_text like '%' || lower(p_q) || '%'
            or similarity(p.search_text, lower(p_q)) > 0.25
            or word_similarity(lower(p_q), p.search_text) > 0.45)
       and (p_in_stock is not true or v.stock - v.reserved > 0)
       and (p_min is null or v.price_laari >= p_min)
       and (p_max is null or v.price_laari <= p_max)
       and (p_opt_name is null or p_opt_value is null or v.options ->> p_opt_name = p_opt_value)
     group by p.id
  )
  select b.id, b.slug, b.name_en, b.name_dv, b.category_id, b.min_price, b.max_price, b.available,
         img.path_800, img.path_400, count(*) over ()
    from base b
    left join lateral (select i.path_800, i.path_400 from product_images i
                        where i.product_id = b.id order by i.position limit 1) img on true
   order by case when p_sort = 'price_asc' then b.min_price end asc,
            case when p_sort = 'price_desc' then b.min_price end desc,
            case when p_sort = 'name' then b.name_en end asc,
            b.created_at desc
   limit least(greatest(p_limit, 1), 60) offset greatest(p_offset, 0);
$$;

create or replace function public.option_facets() returns table (name text, value text)
language sql stable security invoker set search_path = public as $$
  select distinct k, v.options ->> k
    from variants v
    join products p on p.id = v.product_id and p.status = 'active'
   cross join lateral jsonb_object_keys(v.options) k
   where v.active
   order by 1, 2;
$$;

create view public.low_stock_variants with (security_invoker = true) as
  select v.id as variant_id, v.sku, v.stock, v.reserved, (v.stock - v.reserved) as available,
         v.low_stock_threshold, p.id as product_id, p.name_en
    from variants v join products p on p.id = v.product_id
   where v.active and p.status <> 'archived' and (v.stock - v.reserved) <= v.low_stock_threshold;

-- ---------- execute grants ----------
revoke all on function public.place_order(jsonb) from public, anon, authenticated;
revoke all on function public._apply_transition(uuid, order_status, text, uuid, text) from public, anon, authenticated;
revoke all on function public.customer_attach_slip(uuid, text, text, integer, text) from public, anon, authenticated;
revoke all on function public.expire_unpaid_orders() from public, anon, authenticated;
revoke all on function public.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
revoke all on function public.slips_due_for_purge() from public, anon, authenticated;
revoke all on function public.write_audit(text, text, text, jsonb, text) from public, anon;
revoke all on function public.staff_set_order_status(uuid, order_status, text) from public, anon;
revoke all on function public.admin_adjust_stock(uuid, integer, text) from public, anon;
revoke all on function public.dashboard_stats(timestamptz, timestamptz) from public, anon;

grant execute on function public.place_order(jsonb) to service_role;
grant execute on function public._apply_transition(uuid, order_status, text, uuid, text) to service_role;
grant execute on function public.customer_attach_slip(uuid, text, text, integer, text) to service_role;
grant execute on function public.expire_unpaid_orders() to service_role;
grant execute on function public.rate_limit_hit(text, integer, integer) to service_role;
grant execute on function public.slips_due_for_purge() to service_role;
grant execute on function public.write_audit(text, text, text, jsonb, text) to authenticated;
grant execute on function public.staff_set_order_status(uuid, order_status, text) to authenticated;
grant execute on function public.admin_adjust_stock(uuid, integer, text) to authenticated;
grant execute on function public.dashboard_stats(timestamptz, timestamptz) to authenticated;
