'use client';
import { useActionState } from 'react';
import { lookupOrderAction, type LookupState } from '@/actions/track';

interface Props {
  defaultOrderNo: string;
  turnstile: React.ReactNode;
  labels: Record<'order_no' | 'contact' | 'submit' | 'err_not_found' | 'err_rate' | 'err_captcha' | 'err_invalid', string>;
}

export function LookupForm({ defaultOrderNo, turnstile, labels }: Props) {
  const [state, action, pending] = useActionState<LookupState, FormData>(lookupOrderAction, {});
  const message = state.error
    ? { not_found: labels.err_not_found, rate: labels.err_rate, captcha: labels.err_captcha, invalid: labels.err_invalid }[state.error]
    : null;
  return (
    <form action={action} className="card space-y-4 p-5">
      <div>
        <label className="label" htmlFor="order_no">{labels.order_no}</label>
        <input id="order_no" name="order_no" required defaultValue={defaultOrderNo} placeholder="FH-001001" className="input" autoComplete="off" />
      </div>
      <div>
        <label className="label" htmlFor="contact">{labels.contact}</label>
        <input id="contact" name="contact" required className="input" autoComplete="off" />
      </div>
      {turnstile}
      {message && <p role="alert" className="text-sm text-red-600">{message}</p>}
      <button className="btn-primary w-full" disabled={pending}>{labels.submit}</button>
    </form>
  );
}
