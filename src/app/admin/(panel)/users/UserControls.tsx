'use client';
import { useActionState, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { changeStaffRoleAction, forceSignOutAction, inviteStaffAction, setCustomerActiveAction, setStaffActiveAction } from '@/actions/admin-users';
import type { ActionResult } from '@/actions/admin-orders';
import { ROLES, ROLE_LABELS } from '@/lib/rbac';

export function InviteForm() {
  const [state, action, pending] = useActionState<ActionResult, FormData>(inviteStaffAction, { ok: false });
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-4">
      <input name="full_name" required minLength={2} placeholder="Full name" className="input" aria-label="Full name" />
      <input name="email" type="email" required placeholder="Email" className="input" aria-label="Email" />
      <select name="role" defaultValue="viewer" className="input" aria-label="Role">
        {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
      </select>
      <button className="btn-primary" disabled={pending}>Send invitation</button>
      {state.error && <p role="alert" className="text-sm text-red-600 sm:col-span-4">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-brand-700 sm:col-span-4">Invitation sent. They choose a password, then set up two-factor authentication.</p>}
    </form>
  );
}

interface Member { user_id: string; email: string; full_name: string; role: string; active: boolean }

export function StaffRow({ member, isSelf }: { member: Member; isSelf: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState('');
  const run = (fn: () => Promise<ActionResult>, ok?: string) =>
    start(async () => {
      const res = await fn();
      setMsg(res.ok ? ok ?? '' : res.error ?? 'Failed.');
      router.refresh();
    });

  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 p-4 ${member.active ? '' : 'opacity-60'}`}>
      <div>
        <p className="font-medium">{member.full_name || member.email}{isSelf && <span className="ms-2 text-xs text-gray-500">(you)</span>}</p>
        <p className="text-sm text-gray-500">{member.email}{!member.active && ' · deactivated'}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          defaultValue={member.role}
          disabled={pending}
          aria-label={`Role for ${member.email}`}
          className="input w-auto"
          onChange={(e) => {
            if (!window.confirm(`Change role to ${ROLE_LABELS[e.target.value as keyof typeof ROLE_LABELS]}?`)) return void router.refresh();
            run(() => changeStaffRoleAction({ userId: member.user_id, role: e.target.value }), 'Role updated.');
          }}
        >
          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </select>
        {!isSelf && (
          <>
            <button className="btn-secondary px-3 py-1 text-sm" disabled={pending} onClick={() => window.confirm('Sign this person out everywhere now?') && run(() => forceSignOutAction({ userId: member.user_id }), 'Signed out.')}>
              Force sign-out
            </button>
            <button className="btn-secondary px-3 py-1 text-sm" disabled={pending} onClick={() => window.confirm(member.active ? 'Deactivate this account? They are signed out immediately.' : 'Reactivate this account?') && run(() => setStaffActiveAction({ userId: member.user_id, active: !member.active }))}>
              {member.active ? 'Deactivate' : 'Reactivate'}
            </button>
          </>
        )}
      </div>
      {msg && <p role="status" className="w-full text-sm text-gray-600">{msg}</p>}
    </div>
  );
}

export function CustomerRow({ customer }: { customer: { user_id: string; full_name: string; phone: string; active: boolean } }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className={`flex items-center justify-between gap-3 p-4 text-sm ${customer.active ? '' : 'opacity-60'}`}>
      <div>
        <p className="font-medium">{customer.full_name || 'Customer'}</p>
        <p className="text-gray-500">{customer.phone}{!customer.active && ' · deactivated'}</p>
      </div>
      <button
        className="btn-secondary px-3 py-1 text-sm"
        disabled={pending}
        onClick={() => window.confirm(customer.active ? 'Deactivate this customer account?' : 'Reactivate this customer account?') && start(async () => { await setCustomerActiveAction({ userId: customer.user_id, active: !customer.active }); router.refresh(); })}
      >
        {customer.active ? 'Deactivate' : 'Reactivate'}
      </button>
    </div>
  );
}
