import { notFound, redirect } from 'next/navigation';
import { getT } from '@/i18n';
import { createAdminClient } from '@/lib/supabase/admin';
import { loadOrderForCustomer, loadOrderParts } from '@/lib/orders';
import { formatMVR } from '@/lib/money';
import { SlipUpload } from '../SlipUpload';
import type { Key } from '@/i18n/en';
import type { ShopSettings } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function TrackOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNo: string }>;
  searchParams: Promise<{ t?: string; new?: string }>;
}) {
  const { orderNo } = await params;
  const { t: token, new: isNew } = await searchParams;
  const { t, lang } = await getT();

  if (!/^FH-\d{6}$/.test(orderNo)) notFound();
  const order = await loadOrderForCustomer(orderNo, token);
  if (!order) redirect(`/track?no=${encodeURIComponent(orderNo)}`);

  const admin = createAdminClient();
  const [{ items, history }, { data: shop }, { count: slipCount }] = await Promise.all([
    loadOrderParts(order.id),
    admin.from('shop_settings').select('*').eq('id', 1).single(),
    admin.from('order_slips').select('id', { count: 'exact', head: true }).eq('order_id', order.id),
  ]);
  const s = shop as ShopSettings;
  const statusLabel = (st: string) => t(`status_${st}` as Key);
  const canUpload = (order.status === 'pending' || order.status === 'slip_uploaded') && (slipCount ?? 0) < 3;
  const tq = token ? `?t=${encodeURIComponent(token)}` : '';

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {isNew && (
        <div className="rounded-xl bg-brand-50 p-4 text-brand-800">
          <p className="font-semibold">{t('order_placed')}</p>
          <p className="text-sm">{t('keep_link')}</p>
        </div>
      )}

      <div className="card space-y-2 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold">
            {t('order_no')}: {order.order_no}
          </h1>
          <span className="rounded-full bg-brand-100 px-3 py-1 text-sm font-medium text-brand-800">{statusLabel(order.status)}</span>
        </div>
        {order.status === 'rejected' && order.rejection_reason && (
          <p className="text-sm text-red-700">
            {t('rejection_reason')}: {order.rejection_reason}
          </p>
        )}
        {order.status === 'pending' && (
          <p className="text-sm text-gray-600">
            {t('pay_by')}: {new Date(order.payment_due_at).toLocaleString(lang === 'dv' ? 'dv-MV' : 'en-GB', { timeZone: 'Indian/Maldives' })}
          </p>
        )}
      </div>

      {(order.status === 'pending' || order.status === 'slip_uploaded') && (
        <div className="card space-y-3 p-5">
          <h2 className="font-semibold">{t('pay_title')}</h2>
          <p className="text-sm text-gray-700">{t('pay_instructions')}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-gray-500">{t('bank_name')}</dt>
            <dd>{s.bank_name}</dd>
            <dt className="text-gray-500">{t('account_name')}</dt>
            <dd>{s.bank_account_name}</dd>
            <dt className="text-gray-500">{t('account_number')}</dt>
            <dd className="font-mono">{s.bank_account_number}</dd>
            <dt className="text-gray-500">{t('total')}</dt>
            <dd className="font-semibold">{formatMVR(order.total_laari)}</dd>
            <dt className="text-gray-500">{t('payment_reference')}</dt>
            <dd className="font-mono">{order.order_no}</dd>
          </dl>
          {canUpload && (
            <SlipUpload
              orderNo={order.order_no}
              token={token ?? null}
              labels={{
                upload_slip: t('upload_slip'),
                slip_hint: t('slip_hint'),
                uploading: t('uploading'),
                slip_uploaded_ok: t('slip_uploaded_ok'),
                err_generic: t('err_generic'),
                err_rate: t('err_rate'),
              }}
            />
          )}
        </div>
      )}

      <div className="card p-5">
        <h2 className="mb-3 font-semibold">{t('items')}</h2>
        <ul className="space-y-2 text-sm">
          {items.map((i) => (
            <li key={i.id} className="flex justify-between gap-2">
              <span>
                {lang === 'dv' && i.name_dv ? i.name_dv : i.name_en} × {i.qty}
                <span className="block text-xs text-gray-500">{Object.values(i.options).join(' / ')}</span>
              </span>
              <span>{formatMVR(i.unit_price_laari * i.qty)}</span>
            </li>
          ))}
        </ul>
        <hr className="my-3" />
        <div className="space-y-1 text-sm">
          <div className="flex justify-between"><span>{t('subtotal')}</span><span>{formatMVR(order.subtotal_laari)}</span></div>
          <div className="flex justify-between"><span>{t('delivery_fee')}</span><span>{formatMVR(order.delivery_fee_laari)}</span></div>
          {order.gst_rate_bps > 0 && (
            <div className="flex justify-between text-gray-600">
              <span>{order.prices_include_gst ? t('gst_included') : t('gst')}</span>
              <span>{formatMVR(order.gst_laari)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-semibold"><span>{t('total')}</span><span>{formatMVR(order.total_laari)}</span></div>
        </div>
        {(order.status === 'approved' || order.status === 'delivered') && (
          <a className="btn-secondary mt-4 inline-flex" href={`/track/${order.order_no}/invoice${tq}`} target="_blank" rel="noopener">
            {t('gst_invoice')}
          </a>
        )}
      </div>

      <div className="card p-5">
        <h2 className="mb-3 font-semibold">{t('history')}</h2>
        <ol className="space-y-2 text-sm">
          {history.map((h) => (
            <li key={h.id} className="flex justify-between gap-2">
              <span>
                {statusLabel(h.to_status)}
                {h.note && <span className="block text-xs text-gray-500">{h.note}</span>}
              </span>
              <time className="text-xs text-gray-500" dateTime={h.created_at}>
                {new Date(h.created_at).toLocaleString('en-GB', { timeZone: 'Indian/Maldives' })}
              </time>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
