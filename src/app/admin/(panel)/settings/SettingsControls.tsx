'use client';
import { useActionState } from 'react';
import type { ActionResult } from '@/actions/admin-orders';
import { laariToMvrInput } from '@/lib/money';
import type { DeliveryZone, ShopSettings } from '@/lib/types';

type Action = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;

export function SettingsForm({ settings: s, action }: { settings: ShopSettings; action: Action }) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(action, { ok: false });
  const field = (name: string, label: string, value: string | number, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} defaultValue={value} className="input" {...extra} />
    </div>
  );
  return (
    <form action={formAction} className="card space-y-6 p-5">
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Shop</legend>
        {field('shop_name', 'Shop name', s.shop_name, { required: true })}
        {field('contact_phone', 'Contact phone', s.contact_phone)}
        {field('contact_email', 'Contact email', s.contact_email, { type: 'email' })}
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Bank account shown at checkout</legend>
        {field('bank_name', 'Bank', s.bank_name)}
        {field('bank_account_name', 'Account name', s.bank_account_name)}
        {field('bank_account_number', 'Account number', s.bank_account_number)}
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 font-semibold">GST</legend>
        {field('gst_percent', 'GST rate (%)', (s.gst_rate_bps / 100).toString(), { type: 'number', step: '0.01', min: 0, max: 50 })}
        {field('gst_number', 'GST registration number', s.gst_number)}
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" name="prices_include_gst" defaultChecked={s.prices_include_gst} /> Listed prices already include GST
        </label>
        <p className="text-xs text-gray-500 sm:col-span-3">Set the rate to 0 to hide GST. The rate in force when an order is placed is saved on that order.</p>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 font-semibold">Operations</legend>
        {field('payment_window_hours', 'Payment window (hours)', s.payment_window_hours, { type: 'number', min: 1, max: 720 })}
        {field('slip_retention_months', 'Keep bank slips (months)', s.slip_retention_months, { type: 'number', min: 1, max: 120 })}
        {field('low_stock_default', 'Default low-stock level', s.low_stock_default, { type: 'number', min: 0 })}
      </fieldset>

      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-brand-700">Settings saved.</p>}
      <button className="btn-primary" disabled={pending}>Save settings</button>
    </form>
  );
}

export function ZoneRow({ zone, action }: { zone: DeliveryZone | null; action: Action }) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(action, { ok: false });
  return (
    <form action={formAction} className="card grid gap-3 p-4 sm:grid-cols-5">
      <input name="atoll" required placeholder="Atoll (e.g. HDh)" defaultValue={zone?.atoll} className="input" aria-label="Atoll" />
      <input name="island" placeholder="Island (optional)" defaultValue={zone?.island} className="input" aria-label="Island" />
      <input name="fee" required inputMode="decimal" placeholder="Fee (MVR)" defaultValue={laariToMvrInput(zone?.fee_laari)} className="input" aria-label="Fee in MVR" />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={zone ? zone.active : true} /> Active</label>
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>{zone ? 'Save' : 'Add'}</button>
        {state.error && <p role="alert" className="text-xs text-red-600">{state.error}</p>}
        {state.ok && <p role="status" className="text-xs text-brand-700">Saved</p>}
      </div>
    </form>
  );
}
