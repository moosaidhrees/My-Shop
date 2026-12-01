'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { cartTotal, getCart, removeFromCart, setQty, type CartLine } from '@/lib/cart';
import { formatMVR } from '@/lib/money';
import { en } from '@/i18n/en';
import { dv } from '@/i18n/dv';

// Cart is client-rendered (localStorage); copy follows the "lang" cookie read client-side.
function useT() {
  const [lang, setLang] = useState<'en' | 'dv'>('dv');
  useEffect(() => {
    const m = document.cookie.match(/(?:^|; )lang=([^;]+)/);
    if (m?.[1] === 'en' || m?.[1] === 'dv') setLang(m[1]);
  }, []);
  const dict = lang === 'en' ? en : dv;
  return { t: (k: keyof typeof en) => dict[k], lang };
}

export default function CartPage() {
  const { t, lang } = useT();
  const [lines, setLines] = useState<CartLine[]>([]);

  useEffect(() => {
    const update = () => setLines(getCart());
    update();
    window.addEventListener('fihaara:cart', update);
    return () => window.removeEventListener('fihaara:cart', update);
  }, []);

  return (
    <div className="max-w-2xl">
      <h1 className="mb-4 text-2xl font-bold">{t('cart_title')}</h1>
      {lines.length === 0 ? (
        <div className="space-y-4">
          <p className="text-gray-600">{t('cart_empty')}</p>
          <Link href="/products" className="btn-primary inline-flex">
            {t('continue_shopping')}
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {lines.map((l) => (
            <div key={l.variantId} className="card flex gap-3 p-3">
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                {l.image && <Image src={l.image} alt={lang === 'dv' ? l.nameDv || l.nameEn : l.nameEn} fill sizes="80px" className="object-cover" />}
              </div>
              <div className="flex-1">
                <p className="font-medium">{lang === 'dv' ? l.nameDv || l.nameEn : l.nameEn}</p>
                <p className="text-sm text-gray-500">{Object.values(l.options).join(' / ')}</p>
                <p className="text-brand-700">{formatMVR(l.priceLaari)}</p>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={l.qty}
                    onChange={(e) => setQty(l.variantId, Number(e.target.value) || 1)}
                    className="input w-20"
                  />
                  <button className="text-sm text-red-600 hover:underline" onClick={() => removeFromCart(l.variantId)}>
                    {t('remove')}
                  </button>
                </div>
              </div>
            </div>
          ))}

          <div className="card space-y-2 p-4">
            <div className="flex justify-between font-semibold">
              <span>{t('subtotal')}</span>
              <span>{formatMVR(cartTotal(lines))}</span>
            </div>
            <p className="text-xs text-gray-500">Delivery fee and GST are calculated at checkout.</p>
          </div>

          <Link href="/checkout" className="btn-primary block text-center">
            {t('checkout')}
          </Link>
        </div>
      )}
    </div>
  );
}
