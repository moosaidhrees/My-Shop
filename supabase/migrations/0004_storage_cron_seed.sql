-- ---------- storage buckets ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('product-images', 'product-images', true, 5242880, array['image/webp', 'image/jpeg', 'image/png']),
  ('slips', 'slips', false, 5242880, array['image/webp', 'image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do nothing;

-- Product photos: anyone can read; only staff with products.manage (and 2FA) can write.
create policy "product images public read" on storage.objects for select
  using (bucket_id = 'product-images');
create policy "product images staff insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and public.has_perm('products.manage'));
create policy "product images staff update" on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and public.has_perm('products.manage'));
create policy "product images staff delete" on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and public.has_perm('products.manage'));
-- Bank slips: NO policies. Only the server (service role) creates signed upload and read links.

-- ---------- roles and permissions ----------
insert into public.roles (role, label) values
  ('super_admin', 'Super Admin'),
  ('product_manager', 'Product Manager'),
  ('order_manager', 'Order Manager'),
  ('viewer', 'Viewer');

insert into public.role_permissions (role, permission) values
  ('super_admin', 'dashboard.view'), ('super_admin', 'products.view'), ('super_admin', 'products.manage'),
  ('super_admin', 'orders.view'), ('super_admin', 'orders.manage'), ('super_admin', 'orders.export'),
  ('super_admin', 'settings.manage'), ('super_admin', 'users.manage'), ('super_admin', 'audit.view'),
  ('product_manager', 'products.view'), ('product_manager', 'products.manage'),
  ('order_manager', 'dashboard.view'), ('order_manager', 'products.view'), ('order_manager', 'orders.view'),
  ('order_manager', 'orders.manage'), ('order_manager', 'orders.export'),
  ('viewer', 'dashboard.view'), ('viewer', 'products.view'), ('viewer', 'orders.view');

-- ---------- scheduled job: expire unpaid orders every 30 minutes ----------
-- pg_cron must be enabled (Dashboard > Database > Extensions). If it is not, this block only warns.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('expire-unpaid-orders', '*/30 * * * *', 'select public.expire_unpaid_orders()');
exception when others then
  raise notice 'pg_cron not available: enable it, then run: select cron.schedule(''expire-unpaid-orders'', ''*/30 * * * *'', ''select public.expire_unpaid_orders()'');';
end;
$$;
