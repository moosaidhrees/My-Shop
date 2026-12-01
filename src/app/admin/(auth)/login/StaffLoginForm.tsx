'use client';
import { useActionState } from 'react';
import { staffSignInAction, type StaffAuthState } from '@/actions/admin-auth';

const MESSAGES: Record<string, string> = {
  invalid: 'Please enter your email and password.',
  credentials: 'Incorrect email or password.',
  rate: 'Too many attempts. Please wait 15 minutes and try again.',
  captcha: 'Could not verify you are human. Please try again.',
  noaccess: 'This account does not have admin access.',
  generic: 'Something went wrong. Please try again.',
};

export function StaffLoginForm({ turnstile }: { turnstile: React.ReactNode }) {
  const [state, action, pending] = useActionState<StaffAuthState, FormData>(staffSignInAction, {});
  return (
    <form action={action} className="card space-y-4 p-5">
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" required className="input" autoComplete="username" />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" required className="input" autoComplete="current-password" />
      </div>
      {turnstile}
      {state.error && <p role="alert" className="text-sm text-red-600">{MESSAGES[state.error]}</p>}
      <button className="btn-primary w-full" disabled={pending}>Continue</button>
    </form>
  );
}
