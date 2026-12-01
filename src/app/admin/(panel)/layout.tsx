import Link from 'next/link';
import { requireStaff } from '@/lib/staff';
import { can, ROLE_LABELS, type Permission } from '@/lib/rbac';
import { staffSignOutAction } from '@/actions/admin-auth';

export const dynamic = 'force-dynamic';

const NAV: { href: string; label: string; perm: Permission }[] = [
  { href: '/admin', label: 'Dashboard', perm: 'dashboard.view' },
  { href: '/admin/orders', label: 'Orders', perm: 'orders.view' },
  { href: '/admin/products', label: 'Products', perm: 'products.view' },
  { href: '/admin/categories', label: 'Categories', perm: 'products.view' },
  { href: '/admin/users', label: 'Users', perm: 'users.manage' },
  { href: '/admin/settings', label: 'Settings', perm: 'settings.manage' },
  { href: '/admin/audit', label: 'Audit log', perm: 'audit.view' },
];

/**
 * Every admin page passes through here. requireStaff() verifies the session, an ACTIVE staff profile,
 * and a two-factor (aal2) session on the server; pages then check their own specific permission.
 */
export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const { staff } = await requireStaff();
  const items = NAV.filter((n) => can(staff.role, n.perm));

  return (
    <div dir="ltr" className="-mx-4 -my-6 min-h-[80vh] bg-gray-50">
      <div className="border-b bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <nav className="flex flex-wrap gap-4 text-sm font-medium" aria-label="Admin">
            {items.map((n) => (
              <Link key={n.href} href={n.href} className="hover:text-brand-700">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-3 text-sm text-gray-600">
            <span>
              {staff.email} · {ROLE_LABELS[staff.role]}
            </span>
            <form action={staffSignOutAction}>
              <button className="btn-secondary px-3 py-1 text-sm">Sign out</button>
            </form>
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-6">{children}</div>
    </div>
  );
}
