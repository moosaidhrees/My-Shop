-- Stallion Fresh schema. Money is stored as integer laari (1 MVR = 100 laari).
create extension if not exists pgcrypto;
create extension if not exists pg_trgm with schema extensions;

create type public.order_status as enum ('pending', 'slip_uploaded', 'approved', 'delivered', 'rejected');
create type public.product_status as enum ('draft', 'active', 'archived');

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- access control ----------
create table public.roles (
  role text primary key,
  label text not null
);

create table public.role_permissions (
  role text not null references public.roles(role) on delete cascade,
  permission text not null,
  primary key (role, permission)
);

create table public.staff_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null references public.roles(role),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- customers ----------
create table public.customer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default '',
  zone_id uuid,
  address_line text not null,
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- ---------- delivery and settings ----------
create table public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  atoll text not null,
  island text not null default '',
  fee_laari integer not null check (fee_laari >= 0),
  active boolean not null default true,
  unique (atoll, island)
);

create table public.shop_settings (
  id smallint primary key default 1 check (id = 1),
  shop_name text not null default 'Stallion Fresh',
  contact_phone text not null default '',
  contact_email text not null default '',
  bank_name text not null default '',
  bank_account_name text not null default '',
  bank_account_number text not null default '',
  payment_window_hours integer not null default 48 check (payment_window_hours between 1 and 720),
  slip_retention_months integer not null default 12 check (slip_retention_months between 1 and 120),
  low_stock_default integer not null default 5 check (low_stock_default >= 0),
  gst_rate_bps integer not null default 0 check (gst_rate_bps between 0 and 5000), -- 800 = 8.00%
  prices_include_gst boolean not null default true,
  gst_number text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.shop_settings default values;

-- ---------- catalog ----------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories(id) on delete restrict,
  slug text not null unique,
  name_en text not null,
  name_dv text not null default '',
  image_path text,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete restrict,
  slug text not null unique,
  name_en text not null,
  name_dv text not null default '',
  desc_en text not null default '',
  desc_dv text not null default '',
  status public.product_status not null default 'draft',
  search_text text generated always as (
    lower(coalesce(name_en, '') || ' ' || coalesce(name_dv, '') || ' ' || coalesce(desc_en, '') || ' ' || coalesce(desc_dv, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger products_updated before update on public.products
  for each row execute function public.set_updated_at();
create index products_category_idx on public.products (category_id, status);
create index products_search_trgm on public.products using gin (search_text extensions.gin_trgm_ops);

create table public.variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  sku text not null unique,
  options jsonb not null default '{}'::jsonb, -- e.g. {"Size":"M","Colour":"Red"}
  price_laari integer not null check (price_laari >= 0),
  compare_at_laari integer check (compare_at_laari is null or compare_at_laari >= 0),
  stock integer not null default 0,           -- units on hand
  reserved integer not null default 0,        -- units held by open orders
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  constraint variants_stock_valid check (stock >= 0 and reserved >= 0 and reserved <= stock)
);
create index variants_product_idx on public.variants (product_id);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid references public.variants(id) on delete set null,
  path_400 text not null,
  path_800 text not null,
  path_1600 text not null,
  alt_en text not null default '',
  alt_dv text not null default '',
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, position);

-- ---------- orders ----------
create sequence public.order_no_seq start 1001;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique default ('FH-' || lpad(nextval('public.order_no_seq')::text, 6, '0')),
  status public.order_status not null default 'pending',
  customer_user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  phone text not null,
  email text not null,
  lang text not null default 'en',
  zone_id uuid references public.delivery_zones(id),
  atoll text not null,
  island text not null default '',
  address text not null,
  notes text not null default '',
  subtotal_laari integer not null default 0,
  delivery_fee_laari integer not null default 0,
  gst_laari integer not null default 0,
  total_laari integer not null default 0,
  gst_rate_bps integer not null default 0,
  prices_include_gst boolean not null default true,
  tracking_token_hash text not null,
  idempotency_key text not null unique,
  rejection_reason text,
  internal_notes text not null default '',
  payment_due_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger orders_updated before update on public.orders
  for each row execute function public.set_updated_at();
create index orders_status_idx on public.orders (status, created_at desc);
create index orders_phone_idx on public.orders (phone);
create index orders_email_idx on public.orders (lower(email));
create index orders_user_idx on public.orders (customer_user_id);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  variant_id uuid references public.variants(id) on delete set null,
  name_en text not null,
  name_dv text not null default '',
  sku text not null,
  options jsonb not null default '{}'::jsonb,
  unit_price_laari integer not null,
  qty integer not null check (qty > 0)
);
create index order_items_order_idx on public.order_items (order_id);

create table public.order_slips (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  path text not null unique,
  sha256 text not null,
  size_bytes integer not null,
  mime text not null,
  duplicate_of_order uuid references public.orders(id) on delete set null,
  created_at timestamptz not null default now()
);
create index order_slips_order_idx on public.order_slips (order_id);
create index order_slips_sha_idx on public.order_slips (sha256);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status public.order_status,
  to_status public.order_status not null,
  actor uuid,
  actor_label text not null default '',
  note text not null default '',
  created_at timestamptz not null default now()
);
create index order_history_order_idx on public.order_status_history (order_id, created_at);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid references public.variants(id) on delete set null,
  kind text not null check (kind in ('adjust', 'reserve', 'release', 'deliver')),
  delta integer not null,
  reason text not null default '',
  order_id uuid references public.orders(id) on delete set null,
  actor uuid,
  created_at timestamptz not null default now()
);
create index stock_movements_variant_idx on public.stock_movements (variant_id, created_at desc);

-- ---------- audit and rate limiting ----------
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid,
  actor_email text not null default '',
  action text not null,
  entity text not null default '',
  entity_id text not null default '',
  details jsonb not null default '{}'::jsonb,
  ip text not null default '',
  created_at timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);
