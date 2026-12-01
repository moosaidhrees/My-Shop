-- Row Level Security: deny by default, then allow explicitly.
alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.staff_profiles enable row level security;
alter table public.customer_profiles enable row level security;
alter table public.addresses enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.shop_settings enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.variants enable row level security;
alter table public.product_images enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_slips enable row level security;
alter table public.order_status_history enable row level security;
alter table public.stock_movements enable row level security;
alter table public.audit_log enable row level security;
alter table public.rate_limits enable row level security; -- no policies: service role only

-- access control
create policy roles_read on public.roles for select to authenticated using (true);
create policy role_permissions_read on public.role_permissions for select to authenticated using (true);
create policy staff_read on public.staff_profiles for select to authenticated
  using (user_id = auth.uid() or public.has_perm('users.manage'));
create policy staff_update on public.staff_profiles for update to authenticated
  using (public.has_perm('users.manage')) with check (public.has_perm('users.manage'));
-- inserts and deletes on staff_profiles happen only through the service role (invitations).

-- customers
create policy customer_self on public.customer_profiles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy customer_staff_read on public.customer_profiles for select to authenticated
  using (public.has_perm('users.manage'));
create policy customer_staff_update on public.customer_profiles for update to authenticated
  using (public.has_perm('users.manage')) with check (public.has_perm('users.manage'));
create policy address_self on public.addresses for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- delivery and settings
create policy zones_read on public.delivery_zones for select to anon, authenticated
  using (active or public.has_perm('settings.manage'));
create policy zones_manage on public.delivery_zones for all to authenticated
  using (public.has_perm('settings.manage')) with check (public.has_perm('settings.manage'));
create policy settings_read on public.shop_settings for select to anon, authenticated using (true);
create policy settings_update on public.shop_settings for update to authenticated
  using (public.has_perm('settings.manage')) with check (public.has_perm('settings.manage'));

-- catalog
create policy categories_read on public.categories for select to anon, authenticated
  using (active or public.has_perm('products.view'));
create policy categories_manage on public.categories for all to authenticated
  using (public.has_perm('products.manage')) with check (public.has_perm('products.manage'));

create policy products_read on public.products for select to anon, authenticated
  using (status = 'active' or public.has_perm('products.view'));
create policy products_manage on public.products for all to authenticated
  using (public.has_perm('products.manage')) with check (public.has_perm('products.manage'));

create policy variants_read on public.variants for select to anon, authenticated
  using ((active and exists (select 1 from public.products p where p.id = product_id and p.status = 'active'))
         or public.has_perm('products.view'));
create policy variants_manage on public.variants for all to authenticated
  using (public.has_perm('products.manage')) with check (public.has_perm('products.manage'));

create policy images_read on public.product_images for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id and p.status = 'active')
         or public.has_perm('products.view'));
create policy images_manage on public.product_images for all to authenticated
  using (public.has_perm('products.manage')) with check (public.has_perm('products.manage'));

-- orders: staff only. Customers and guests never query these tables through the API; the server
-- reads an order only after checking ownership or a secret tracking token (src/lib/orders.ts), so
-- columns such as internal_notes and tracking_token_hash can never leak to a customer's browser.
-- All writes go through security-definer functions.
create policy orders_read on public.orders for select to authenticated
  using (public.has_perm('orders.view'));
create policy order_items_read on public.order_items for select to authenticated
  using (public.has_perm('orders.view'));
create policy order_history_read on public.order_status_history for select to authenticated
  using (public.has_perm('orders.view'));
create policy order_slips_read on public.order_slips for select to authenticated
  using (public.has_perm('orders.view'));

create policy stock_movements_read on public.stock_movements for select to authenticated
  using (public.has_perm('products.view'));
create policy audit_read on public.audit_log for select to authenticated
  using (public.has_perm('audit.view'));
