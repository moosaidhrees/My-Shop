import { requireStaff } from '@/lib/staff';
import { ROLE_LABELS, ROLE_PERMISSIONS, ROLES } from '@/lib/rbac';
import { InviteForm, StaffRow, CustomerRow } from './UserControls';

export default async function AdminUsersPage() {
  const { supabase, staff } = await requireStaff('users.manage');

  const [{ data: team }, { data: customers }] = await Promise.all([
    supabase.from('staff_profiles').select('user_id, email, full_name, role, active, created_at').order('created_at'),
    supabase.from('customer_profiles').select('user_id, full_name, phone, active, created_at').order('created_at', { ascending: false }).limit(100),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <h1 className="text-2xl font-bold">Users and roles</h1>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Staff</h2>
        <div className="card divide-y">
          {(team ?? []).map((m) => (
            <StaffRow key={m.user_id} member={m} isSelf={m.user_id === staff.userId} />
          ))}
        </div>
        <details className="card p-4">
          <summary className="cursor-pointer font-medium text-brand-700">Invite a team member</summary>
          <div className="mt-3"><InviteForm /></div>
        </details>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">What each role can do</h2>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-500"><tr><th className="p-3">Role</th><th>Permissions</th></tr></thead>
            <tbody>
              {ROLES.map((r) => (
                <tr key={r} className="border-t"><td className="p-3 font-medium">{ROLE_LABELS[r]}</td><td className="py-2 text-gray-600">{ROLE_PERMISSIONS[r].join(', ')}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Customer accounts</h2>
        <div className="card divide-y">
          {(customers ?? []).length === 0 && <p className="p-4 text-sm text-gray-500">No customer accounts yet. Guests who never registered do not appear here.</p>}
          {(customers ?? []).map((c) => <CustomerRow key={c.user_id} customer={c} />)}
        </div>
      </section>
    </div>
  );
}
