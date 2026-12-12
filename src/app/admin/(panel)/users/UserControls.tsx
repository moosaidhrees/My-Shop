'use client';
import { useActionState, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { changeStaffRoleAction, forceSignOutAction, createStaffAction, deleteCustomerAction, deleteStaffAction, setCustomerActiveAction, setStaffActiveAction } from '@/actions/admin-users';
import type { ActionResult } from '@/actions/admin-orders';
import type { CreateStaffResult } from '@/actions/admin-users';
import { ROLES, ROLE_LABELS } from '@/lib/rbac';

export function InviteForm() {
  const [state, action, pending] = useActionState<CreateStaffResult, FormData>(createStaffAction, { ok: false });
  const [mode, setMode] = useState<'auto' | 'custom'>('auto');
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-3">
      <input name="full_name" required minLength={2} placeholder="Full name" className="input" aria-label="Full name" />
      <input name="email" type="email" required placeholder="Email" className="input" aria-label="Email" />
      <select name="role" defaultValue="viewer" className="input" aria-label="Role">
        {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
      </select>
      <fieldset className="flex flex-wrap items-center gap-4 text-sm sm:col-span-3">
        <legend className="sr-only">Password</legend>
        <label className="flex items-center gap-2"><input type="radio" name="password_mode" value="auto" checked={mode === 'auto'} onChange={() => setMode('auto')} /> Generate a password automatically</label>
        <label className="flex items-center gap-2"><input type="radio" name="password_mode" value="custom" checked={mode === 'custom'} onChange={() => setMode('custom')} /> I will type a password</label>
      </fieldset>
      {mode === 'custom' && (
        <input name="password" type="text" required minLength={12} maxLength={72} autoComplete="off" placeholder="Password (at least 12 characters)" className="input sm:col-span-3" aria-label="Password" />
      )}
      <button className="btn-primary sm:col-span-3 sm:w-fit" disabled={pending}>Create account</button>
      {state.error && <p role="alert" className="text-sm text-red-600 sm:col-span-3">{state.error}</p>}
      {state.ok && (
        <div role="status" className="rounded-lg border border-brand-200 bg-brand-50 p-3 text-sm sm:col-span-3">
          <p className="font-medium text-brand-700">Account created for {state.email}.</p>
          {state.password ? (
            <>
              <p className="mt-1">Password (shown only once, copy it now and send it privately):</p>
              <p className="mt-1 select-all rounded bg-white px-3 py-2 font-mono text-base" dir="ltr">{state.password}</p>
            </>
          ) : (
            <p className="mt-1">They sign in with the password you typed.</p>
          )}
          <p className="mt-1 text-gray-600">On first sign-in they set up two-factor authentication (Authenticator app).</p>
        </div>
      )}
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
            <button
              className="rounded-lg border border-red-300 px-3 py-1 text-sm text-red-700 hover:bg-red-50"
              disabled={pending}
              onClick={() => window.confirm(`Permanently delete ${member.email}? This cannot be undone.`) && run(() => deleteStaffAction({ userId: member.user_id }), 'Deleted.')}
            >
              Delete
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
      <button
        className="rounded-lg border border-red-300 px-3 py-1 text-sm text-red-700 hover:bg-red-50"
        disabled={pending}
        onClick={() => window.confirm('Permanently delete this customer account? Their past orders are kept. This cannot be undone.') && start(async () => { await deleteCustomerAction({ userId: customer.user_id }); router.refresh(); })}
      >
        Delete
      </button>
    </div>
  );
}
