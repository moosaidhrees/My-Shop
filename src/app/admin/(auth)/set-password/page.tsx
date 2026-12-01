'use client';
import { useActionState } from 'react';
import { setStaffPasswordAction, type StaffAuthState } from '@/actions/admin-auth';

const MESSAGES: Record<string, string> = {
  invalid: 'The two passwords do not match.',
  short: 'Password must be at least 12 characters.',
  pwned: 'That password appears in known data breaches. Please choose a different one.',
  generic: 'Something went wrong. Please try again.',
};

export default function SetPasswordPage() {
  const [state, action, pending] = useActionState<StaffAuthState, FormData>(setStaffPasswordAction, {});
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Choose your password</h1>
      <form action={action} className="card space-y-4 p-5">
        <div>
          <label className="label" htmlFor="password">New password</label>
          <input id="password" name="password" type="password" required minLength={12} className="input" autoComplete="new-password" />
          <p className="mt-1 text-xs text-gray-500">At least 12 characters. Use a password you do not use anywhere else.</p>
        </div>
        <div>
          <label className="label" htmlFor="confirm">Confirm password</label>
          <input id="confirm" name="confirm" type="password" required minLength={12} className="input" autoComplete="new-password" />
        </div>
        {state.error && <p role="alert" className="text-sm text-red-600">{MESSAGES[state.error]}</p>}
        <button className="btn-primary w-full" disabled={pending}>Save and continue</button>
      </form>
    </div>
  );
}
