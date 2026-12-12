import Link from 'next/link';
import { requireStaff } from '@/lib/staff';
import { can, ROLE_LABELS, type Permission } from '@/lib/rbac';
import { staffSignOutAction } from '@/actions/admin-auth';
import { AdminNav } from './AdminNav';
import { getLang } from '@/i18n';
import { AdminTranslate } from '@/components/AdminTranslate';

export const dynamic = 'force-dynamic';

const NAV: { href: string; label: string; perm: Permission }[] = [
  { href: '/admin', label: 'Dashboard', perm: 'dashboard.view' },
  { href: '/admin/orders', label: 'Orders', perm: 'orders.view' },
  { href: '/admin/products', label: 'Products', perm: 'products.view' },
  { href: '/admin/categories', label: 'Categories', perm: 'products.view' },
  { href: '/admin/users', label: 'Users & roles', perm: 'users.manage' },
  { href: '/admin/settings', label: 'Settings', perm: 'settings.manage' },
  { href: '/admin/audit', label: 'Audit log', perm: 'audit.view' },
];

/**
 * Every admin page passes through here. requireStaff() verifies the session, an ACTIVE staff profile,
 * and a two-factor (aal2) session on the server; pages then check their own specific permission.
 */
export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const { staff } = await requireStaff();
  const lang = await getLang();
  const items = NAV.filter((n) => can(staff.role, n.perm));

  return (
    <div key={lang} dir={lang === 'dv' ? 'rtl' : 'ltr'} className="-mx-4 -my-6 min-h-[80vh] bg-gray-50">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 md:flex-row">
        <aside className="shrink-0 md:w-52">
          <div className="mb-4 text-xs leading-5 text-gray-500">
            <p>Signed in as</p>
            <p className="break-all">{staff.email}</p>
            <p>
              Role: <span className="font-semibold">{ROLE_LABELS[staff.role]}</span>
            </p>
          </div>
          <AdminNav items={items.map(({ href, label }) => ({ href, label }))} />
          <form action={staffSignOutAction} className="mt-4">
            <button className="btn-secondary px-3 py-1 text-sm">Sign out</button>
          </form>
        </aside>
        <div className="min-w-0 flex-1">{children}</div>
        {lang === 'dv' && <AdminTranslate />}
      </div>
    </div>
  );
}
