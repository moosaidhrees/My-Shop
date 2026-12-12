import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireStaff } from '@/lib/staff';
import { can } from '@/lib/rbac';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatMVR } from '@/lib/money';
import { getT, pick } from '@/i18n';
import { OrderActions } from './OrderActions';
import { OrderEditForm } from './OrderEditForm';
import type { Order, OrderHistory, OrderItem } from '@/lib/types';

interface Slip {
  id: string;
  path: string;
  mime: string;
  size_bytes: number;
  created_at: string;
  duplicate_of_order: string | null;
}

export default async function AdminOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, staff } = await requireStaff('orders.view');
  const { lang } = await getT();

  const [{ data: order }, { data: items }, { data: history }, { data: slips }] = await Promise.all([
    supabase.from('orders').select('*').eq('id', id).maybeSingle(),
    supabase.from('order_items').select('*').eq('order_id', id).order('name_en'),
    supabase.from('order_status_history').select('*').eq('order_id', id).order('created_at'),
    supabase.from('order_slips').select('*').eq('order_id', id).order('created_at', { ascending: false }),
  ]);
  if (!order) notFound();
  const o = order as Order;

  // Slips are in a private bucket: staff see them through short-lived signed links (5 minutes).
  const admin = createAdminClient();
  const slipViews = await Promise.all(
    ((slips ?? []) as Slip[]).map(async (s) => {
      const { data } = await admin.storage.from('slips').createSignedUrl(s.path, 300);
      let dupOrderNo: string | null = null;
      if (s.duplicate_of_order) {
        const { data: d } = await supabase.from('orders').select('order_no').eq('id', s.duplicate_of_order).maybeSingle();
        dupOrderNo = d?.order_no ?? null;
      }
      return { ...s, url: data?.signedUrl ?? null, dupOrderNo };
    }),
  );

  const canManage = can(staff.role, 'orders.manage');
  const editable = o.status === 'pending' || o.status === 'slip_uploaded';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href="/admin/orders" className="text-sm text-brand-700 hover:underline">← Orders</Link>
          <h1 className="text-2xl font-bold">{o.order_no}</h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-brand-100 px-3 py-1 text-sm font-medium capitalize text-brand-800">{o.status.replace('_', ' ')}</span>
          <a className="btn-secondary px-3 py-1 text-sm" href={`/admin/orders/${o.id}/print?kind=invoice`} target="_blank" rel="noopener">Invoice</a>
          <a className="btn-secondary px-3 py-1 text-sm" href={`/admin/orders/${o.id}/print?kind=delivery`} target="_blank" rel="noopener">Delivery note</a>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="mb-3 font-semibold">Payment slips</h2>
            {slipViews.length === 0 ? (
              <p className="text-sm text-gray-500">No slip uploaded yet.</p>
            ) : (
              <ul className="space-y-4">
                {slipViews.map((s) => (
                  <li key={s.id} className="space-y-2">
                    {s.dupOrderNo && (
                      <p role="alert" className="rounded bg-amber-50 p-2 text-sm text-amber-800">
                        Warning: this exact file was also uploaded for order {s.dupOrderNo}.
                      </p>
                    )}
                    {s.url && s.mime.startsWith('image/') ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <a href={s.url} target="_blank" rel="noopener noreferrer"><img src={s.url} alt={`Bank slip uploaded ${s.created_at}`} className="max-h-96 rounded border" /></a>
                    ) : s.url ? (
                      <a className="btn-secondary inline-flex" href={s.url} target="_blank" rel="noopener noreferrer">Open PDF slip</a>
                    ) : (
                      <p className="text-sm text-red-600">Could not load this slip.</p>
                    )}
                    <p className="text-xs text-gray-500">{new Date(s.created_at).toLocaleString('en-GB', { timeZone: 'Indian/Maldives' })} · {(s.size_bytes / 1024).toFixed(0)} KB</p>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 rounded bg-brand-50 p-3 text-sm">
              Match against the bank statement: amount <strong>{formatMVR(o.total_laari)}</strong>, reference <strong className="font-mono">{o.order_no}</strong>.
            </p>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 font-semibold">Items</h2>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-gray-500"><th>Item</th><th>SKU</th><th className="text-right">Qty</th><th className="text-right">Price</th><th className="text-right">Amount</th></tr></thead>
              <tbody>
                {((items ?? []) as OrderItem[]).map((i) => (
                  <tr key={i.id} className="border-t">
                    <td className="py-1">{pick(i, 'name', lang)}<span className="block text-xs text-gray-500">{Object.values(i.options).join(' / ')}</span></td>
                    <td className="font-mono text-xs">{i.sku}</td>
                    <td className="text-right">{i.qty}</td>
                    <td className="text-right">{formatMVR(i.unit_price_laari)}</td>
                    <td className="text-right">{formatMVR(i.unit_price_laari * i.qty)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3 space-y-1 text-sm">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatMVR(o.subtotal_laari)}</span></div>
              <div className="flex justify-between"><span>Delivery</span><span>{formatMVR(o.delivery_fee_laari)}</span></div>
              {o.gst_rate_bps > 0 && <div className="flex justify-between text-gray-600"><span>GST {(o.gst_rate_bps / 100).toFixed(2)}%{o.prices_include_gst ? ' (included)' : ''}</span><span>{formatMVR(o.gst_laari)}</span></div>}
              <div className="flex justify-between text-base font-semibold"><span>Total</span><span>{formatMVR(o.total_laari)}</span></div>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 font-semibold">History</h2>
            <ol className="space-y-2 text-sm">
              {((history ?? []) as OrderHistory[]).map((h) => (
                <li key={h.id} className="flex justify-between gap-3">
                  <span><span className="font-medium capitalize">{h.to_status.replace('_', ' ')}</span> · {h.actor_label || 'system'}{h.note && <span className="block text-xs text-gray-500">{h.note}</span>}</span>
                  <time className="text-xs text-gray-500" dateTime={h.created_at}>{new Date(h.created_at).toLocaleString('en-GB', { timeZone: 'Indian/Maldives' })}</time>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="space-y-6">
          {canManage && <OrderActions orderId={o.id} status={o.status} />}

          <section className="card space-y-1 p-5 text-sm">
            <h2 className="mb-2 font-semibold">Customer</h2>
            <p>{o.customer_name}</p>
            <p>{o.phone}</p>
            <p>{o.email}</p>
            <p className="pt-2">{o.atoll}{o.island ? ` – ${o.island}` : ''}</p>
            <p>{o.address}</p>
            {o.notes && <p className="text-gray-600">Notes: {o.notes}</p>}
          </section>

          {canManage && <OrderEditForm order={o} editable={editable} />}
        </div>
      </div>
    </div>
  );
}

