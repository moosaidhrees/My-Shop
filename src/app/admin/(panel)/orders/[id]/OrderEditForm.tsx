'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { updateOrderAction } from '@/actions/admin-orders';
import type { Order } from '@/lib/types';

export function OrderEditForm({ order, editable }: { order: Order; editable: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  return (
    <form
      className="card space-y-3 p-5"
      action={(fd) => {
        setMsg(null);
        const payload: Record<string, string> = { orderId: order.id, internal_notes: String(fd.get('internal_notes') ?? '') };
        if (editable) {
          payload.customer_name = String(fd.get('customer_name') ?? '');
          payload.phone = String(fd.get('phone') ?? '');
          payload.address = String(fd.get('address') ?? '');
        }
        start(async () => {
          const res = await updateOrderAction(payload);
          setMsg({ ok: res.ok, text: res.ok ? 'Saved.' : res.error ?? 'Failed.' });
          if (res.ok) router.refresh();
        });
      }}
    >
      <h2 className="font-semibold">Edit</h2>
      <div>
        <label className="label" htmlFor="internal_notes">Internal notes (staff only)</label>
        <textarea id="internal_notes" name="internal_notes" defaultValue={order.internal_notes} rows={3} maxLength={2000} className="input" />
      </div>
      {editable ? (
        <>
          <div><label className="label" htmlFor="customer_name">Customer name</label><input id="customer_name" name="customer_name" defaultValue={order.customer_name} className="input" required minLength={2} /></div>
          <div><label className="label" htmlFor="phone">Phone</label><input id="phone" name="phone" defaultValue={order.phone} className="input" required minLength={5} /></div>
          <div><label className="label" htmlFor="address">Address</label><textarea id="address" name="address" defaultValue={order.address} rows={2} className="input" required minLength={3} /></div>
        </>
      ) : (
        <p className="text-xs text-gray-500">Delivery details are locked after approval. Items and prices cannot be edited after an order is placed; reject and re-order instead.</p>
      )}
      <button className="btn-primary w-full" disabled={pending}>Save</button>
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? 'text-sm text-brand-700' : 'text-sm text-red-600'}>{msg.text}</p>}
    </form>
  );
}
