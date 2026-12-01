'use client';
import { useActionState } from 'react';
import type { AuthState } from '@/actions/auth';

interface Props {
  mode: 'login' | 'register';
  action: (prev: AuthState, formData: FormData) => Promise<AuthState>;
  turnstile: React.ReactNode;
  labels: Record<string, string>;
}

export function AuthForm({ mode, action, turnstile, labels }: Props) {
  const [state, formAction, pending] = useActionState<AuthState, FormData>(action, {});
  const errors: Record<string, string> = {
    invalid: labels.err_invalid,
    credentials: labels.err_credentials,
    rate: labels.err_rate,
    captcha: labels.err_captcha,
    short: labels.err_short,
    pwned: labels.err_pwned,
    generic: labels.err_generic,
  };

  if (state.info === 'check_email') {
    return <p role="status" className="card p-5 text-brand-800">{labels.check_email}</p>;
  }

  return (
    <form action={formAction} className="card space-y-4 p-5">
      {mode === 'register' && (
        <div>
          <label className="label" htmlFor="full_name">{labels.full_name}</label>
          <input id="full_name" name="full_name" required minLength={2} maxLength={100} className="input" autoComplete="name" />
        </div>
      )}
      <div>
        <label className="label" htmlFor="email">{labels.email}</label>
        <input id="email" name="email" type="email" required className="input" autoComplete="email" />
      </div>
      <div>
        <label className="label" htmlFor="password">{labels.password}</label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={mode === 'register' ? 12 : undefined}
          className="input"
          autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
        />
        {mode === 'register' && <p className="mt-1 text-xs text-gray-500">{labels.password_hint}</p>}
      </div>
      {turnstile}
      {state.error && <p role="alert" className="text-sm text-red-600">{errors[state.error] ?? labels.err_generic}</p>}
      <button className="btn-primary w-full" disabled={pending}>{mode === 'login' ? labels.sign_in : labels.create_account}</button>
    </form>
  );
}
