'use client';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { clearCart, getCart, setQty } from '@/lib/cart';
import { formatMVR } from '@/lib/money';
import { placeOrderAction } from '@/actions/checkout';
import { priceCartAction, type PricedLine } from '@/actions/cart';
import type { DeliveryZone, ShopSettings } from '@/lib/types';

interface Props {
  zones: DeliveryZone[];
  settings: ShopSettings;
  defaults: { name: string; phone: string; email: string };
  labels: Record<string, string>;
  turnstile: React.ReactNode;
}

export function CheckoutForm({ zones, settings, defaults, labels, turnstile }: Props) {
  const router = useRouter();
  const [lines, setLines] = useState<PricedLine[] | null>(null);
  const [zoneId, setZoneId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const idempotencyKey = useRef<string>('');

  useEffect(() => {
    idempotencyKey.current = crypto.randomUUID();
    const cart = getCart();
    if (cart.length === 0) {
      setLines([]);
      return;
    }
    priceCartAction(cart.map((c) => ({ variantId: c.variantId, qty: c.qty }))).then((priced) => {
      // Sync the stored cart with what the server says is actually available.
      priced.forEach((p) => {
        if (p.problem === 'unavailable') setQty(p.variantId, 0);
        else if (p.problem === 'reduced') setQty(p.variantId, p.qty);
      });
      setLines(priced.filter((p) => p.problem !== 'unavailable'));
    });
  }, []);

  const zone = zones.find((z) => z.id === zoneId);
  const totals = useMemo(() => {
    const subtotal = (lines ?? []).reduce((s, l) => s + l.priceLaari * l.qty, 0);
    const fee = zone?.fee_laari ?? 0;
    const rate = settings.gst_rate_bps;
    let gst = 0;
    let total = subtotal + fee;
    if (rate > 0) {
      if (settings.prices_include_gst) gst = Math.round(((subtotal + fee) * rate) / (10000 + rate));
      else {
        gst = Math.round(((subtotal + fee) * rate) / 10000);
        total += gst;
      }
    }
    return { subtotal, fee, gst, total };
  }, [lines, zone, settings]);

  if (lines === null) return <p>{labels.uploading}</p>;
  if (lines.length === 0) return <p className="text-gray-600">{labels.cart_empty}</p>;

  const errorText = (code: string) =>
    ({ rate: labels.err_rate, captcha: labels.err_captcha, invalid: labels.err_invalid, stock: labels.err_stock, open_orders: labels.err_open_orders }[code] ?? labels.err_generic);

  return (
    <form
      className="grid gap-6 md:grid-cols-[1fr_320px]"
      onSubmit={(e) => {
        // onSubmit (not a form "action") so React does not clear the fields after a failed attempt.
        e.preventDefault();
        setError(null);
        const formData = new FormData(e.currentTarget);
        formData.set('items', JSON.stringify(lines.map((l) => ({ variant_id: l.variantId, qty: l.qty }))));
        formData.set('idempotency_key', idempotencyKey.current);
        startTransition(async () => {
          const res = await placeOrderAction(formData);
          if (res.ok && res.orderNo) {
            clearCart();
            router.push(`/track/${res.orderNo}${res.token ? `?t=${res.token}&new=1` : '?new=1'}`);
          } else {
            setError(errorText(res.error ?? 'generic'));
            // A CAPTCHA token can be used only once: ask for a fresh one for the next attempt.
            (window as unknown as { turnstile?: { reset: () => void } }).turnstile?.reset();
            if (res.error === 'stock') router.refresh();
          }
        });
      }}
    >
      <div className="card space-y-4 p-5">
        <h1 className="text-xl font-bold">{labels.checkout_title}</h1>
        <div>
          <label className="label" htmlFor="name">{labels.name}</label>
          <input id="name" name="name" required minLength={2} maxLength={100} defaultValue={defaults.name} className="input" autoComplete="name" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="phone">{labels.phone}</label>
            <input id="phone" name="phone" required inputMode="tel" defaultValue={defaults.phone} className="input" autoComplete="tel" />
          </div>
          <div>
            <label className="label" htmlFor="email">{labels.email}</label>
            <input id="email" name="email" type="email" required defaultValue={defaults.email} className="input" autoComplete="email" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="zone_id">{labels.zone}</label>
          <select id="zone_id" name="zone_id" required value={zoneId} onChange={(e) => setZoneId(e.target.value)} className="input">
            <option value="">{labels.zone_choose}</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.atoll}{z.island ? ` – ${z.island}` : ''} ({formatMVR(z.fee_laari)})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="address">{labels.address}</label>
          <textarea id="address" name="address" required minLength={3} maxLength={300} rows={2} className="input" autoComplete="street-address" />
        </div>
        <div>
          <label className="label" htmlFor="notes">{labels.notes}</label>
          <textarea id="notes" name="notes" maxLength={500} rows={2} className="input" />
        </div>
        {turnstile}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </div>

      <aside className="card h-fit space-y-3 p-5">
        <ul className="space-y-2 text-sm">
          {lines.map((l) => (
            <li key={l.variantId} className="flex justify-between gap-2">
              <span>
                {l.nameEn} × {l.qty}
                <span className="block text-xs text-gray-500">{Object.values(l.options).join(' / ')}</span>
              </span>
              <span>{formatMVR(l.priceLaari * l.qty)}</span>
            </li>
          ))}
        </ul>
        <hr />
        <div className="flex justify-between text-sm"><span>{labels.subtotal}</span><span>{formatMVR(totals.subtotal)}</span></div>
        <div className="flex justify-between text-sm"><span>{labels.delivery_fee}</span><span>{zone ? formatMVR(totals.fee) : '—'}</span></div>
        {settings.gst_rate_bps > 0 && (
          <div className="flex justify-between text-sm text-gray-600">
            <span>{settings.prices_include_gst ? labels.gst_included : labels.gst} ({(settings.gst_rate_bps / 100).toFixed(0)}%)</span>
            <span>{formatMVR(totals.gst)}</span>
          </div>
        )}
        <div className="flex justify-between text-lg font-semibold"><span>{labels.total}</span><span>{formatMVR(totals.total)}</span></div>
        <button className="btn-primary w-full" disabled={pending || !zoneId}>{pending ? labels.uploading : labels.place_order}</button>
      </aside>
    </form>
  );
}
