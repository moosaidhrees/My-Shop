'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setOrderStatusAction } from '@/actions/admin-orders';

type Status = 'pending' | 'slip_uploaded' | 'approved' | 'delivered' | 'rejected';

export function OrderActions({ orderId, status }: { orderId: string; status: Status }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  function run(to: 'approved' | 'rejected' | 'delivered' | 'pending', confirmText: string, needsNote: boolean) {
    setError('');
    if (needsNote && note.trim() === '') return setError('Please write a reason first.');
    if (!window.confirm(confirmText)) return;
    start(async () => {
      const res = await setOrderStatusAction({ orderId, to, note });
      if (!res.ok) return setError(res.error ?? 'Failed.');
      setNote('');
      router.refresh();
    });
  }

  const closed = status === 'delivered' || status === 'rejected';

  return (
    <section className="card space-y-3 p-5">
      <h2 className="font-semibold">Actions</h2>
      {closed && <p className="text-sm text-gray-500">This order is closed.</p>}

      {status === 'slip_uploaded' && (
        <button className="btn-primary w-full" disabled={pending} onClick={() => run('approved', 'Approve this order? The customer will be notified.', false)}>
          Approve (slip matches)
        </button>
      )}
      {status === 'approved' && (
        <button className="btn-primary w-full" disabled={pending} onClick={() => run('delivered', 'Mark as delivered? Stock will be permanently deducted.', false)}>
          Mark delivered
        </button>
      )}

      {(status === 'pending' || status === 'slip_uploaded' || status === 'approved') && (
        <>
          <div>
            <label className="label" htmlFor="note">
              {status === 'approved' ? 'Reason (required to cancel)' : 'Reason (required to reject or request a new slip)'}
            </label>
            <textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} className="input" />
          </div>
          {status === 'slip_uploaded' && (
            <button className="btn-secondary w-full" disabled={pending} onClick={() => run('pending', 'Ask the customer for a new slip?', true)}>
              Request a new slip
            </button>
          )}
          <button
            className="w-full rounded-lg border border-red-300 px-4 py-2 font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
            disabled={pending}
            onClick={() =>
              run('rejected', status === 'approved' ? 'Cancel this approved order? Reserved stock will be released.' : 'Reject this order? Reserved stock will be released.', true)
            }
          >
            {status === 'approved' ? 'Cancel order' : 'Reject order'}
          </button>
        </>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </section>
  );
}
