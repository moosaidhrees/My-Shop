'use client';
import { useActionState, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { adjustStockAction } from '@/actions/admin-products';
import type { ActionResult } from '@/actions/admin-orders';
import { formatOptions } from '@/lib/validation';
import { laariToMvrInput } from '@/lib/money';
import type { Variant } from '@/lib/types';

interface RowProps {
  productId: string;
  variant: Variant | null;
  canManage: boolean;
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
}

export function VariantRow({ variant, canManage, action }: RowProps) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(action, { ok: false });
  const disabled = !canManage;
  return (
    <form action={formAction} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-6">
      <div className="sm:col-span-2">
        <label className="label">SKU</label>
        <input name="sku" required maxLength={64} defaultValue={variant?.sku} disabled={disabled} className="input font-mono" />
      </div>
      <div className="sm:col-span-4">
        <label className="label">Options</label>
        <input name="options" defaultValue={variant ? formatOptions(variant.options) : ''} placeholder="Size: M, Colour: Red" disabled={disabled} className="input" />
      </div>
      <div>
        <label className="label">Price (MVR)</label>
        <input name="price" required inputMode="decimal" defaultValue={laariToMvrInput(variant?.price_laari)} disabled={disabled} className="input" />
      </div>
      <div>
        <label className="label">Compare-at</label>
        <input name="compare_at" inputMode="decimal" defaultValue={laariToMvrInput(variant?.compare_at_laari)} disabled={disabled} className="input" />
      </div>
      <div>
        <label className="label">Low stock at</label>
        <input name="low_stock_threshold" type="number" min={0} defaultValue={variant?.low_stock_threshold ?? 5} disabled={disabled} className="input" />
      </div>
      {variant ? (
        <div>
          <label className="label">Stock</label>
          <p className="py-2 text-sm">{variant.stock} on hand · {variant.reserved} reserved</p>
        </div>
      ) : (
        <div>
          <label className="label">Initial stock</label>
          <input name="initial_stock" type="number" min={0} defaultValue={0} className="input" />
        </div>
      )}
      <label className="flex items-center gap-2 self-end pb-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={variant ? variant.active : true} disabled={disabled} /> Active
      </label>
      {canManage && (
        <div className="flex items-end gap-3">
          <button className="btn-primary" disabled={pending}>{variant ? 'Save' : 'Add'}</button>
          {state.error && <p role="alert" className="text-xs text-red-600">{state.error}</p>}
          {state.ok && <p role="status" className="text-xs text-brand-700">Saved</p>}
        </div>
      )}
    </form>
  );
}

export function StockForm({ productId, variants }: { productId: string; variants: { id: string; label: string }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="grid gap-3 sm:grid-cols-4"
      action={(fd) => {
        setMsg(null);
        start(async () => {
          const res = await adjustStockAction({
            variantId: String(fd.get('variant')),
            productId,
            delta: Number(fd.get('delta')),
            reason: String(fd.get('reason') ?? ''),
          });
          setMsg({ ok: res.ok, text: res.ok ? 'Stock updated.' : res.error ?? 'Failed.' });
          if (res.ok) router.refresh();
        });
      }}
    >
      <select name="variant" className="input sm:col-span-2" required>
        {variants.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
      </select>
      <input name="delta" type="number" required placeholder="+10 or -3" className="input" aria-label="Change in stock" />
      <input name="reason" required minLength={2} maxLength={200} placeholder="Reason (e.g. new delivery)" className="input" />
      <button className="btn-primary sm:col-span-4 sm:w-fit" disabled={pending}>Apply</button>
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-sm sm:col-span-4 ${msg.ok ? 'text-brand-700' : 'text-red-600'}`}>{msg.text}</p>}
    </form>
  );
}
