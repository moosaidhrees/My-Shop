// Mirrors the role_permissions seed in supabase/migrations/0004_storage_cron_seed.sql.
// The database enforces the same rules through has_perm() and Row Level Security.
export const ROLES = ['super_admin', 'product_manager', 'order_manager', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'dashboard.view',
  'products.view',
  'products.manage',
  'orders.view',
  'orders.manage',
  'orders.export',
  'settings.manage',
  'users.manage',
  'audit.view',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Super Admin',
  product_manager: 'Product Manager',
  order_manager: 'Order Manager',
  viewer: 'Viewer',
};

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  super_admin: PERMISSIONS,
  product_manager: ['products.view', 'products.manage'],
  order_manager: ['dashboard.view', 'products.view', 'orders.view', 'orders.manage', 'orders.export'],
  viewer: ['dashboard.view', 'products.view', 'orders.view'],
};

export const can = (role: Role | null | undefined, perm: Permission): boolean =>
  !!role && ROLE_PERMISSIONS[role]?.includes(perm) === true;

export const isRole = (v: string): v is Role => (ROLES as readonly string[]).includes(v);
