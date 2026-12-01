'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { addToCart } from '@/lib/cart';
import { formatMVR } from '@/lib/money';
import { publicUrl, type ProductImage, type Variant } from '@/lib/types';

interface Props {
  productSlug: string;
  nameEn: string;
  nameDv: string;
  variants: Variant[];
  images: ProductImage[];
  t: Record<'choose_option' | 'qty' | 'add_to_cart' | 'added' | 'in_stock' | 'out_of_stock' | 'cart_title', string>;
}

export function ProductBuyBox({ productSlug, nameEn, nameDv, variants, images, t }: Props) {
  const router = useRouter();
  const optionNames = useMemo(() => [...new Set(variants.flatMap((v) => Object.keys(v.options)))], [variants]);
  const [selected, setSelected] = useState<Record<string, string>>(() => {
    const first = variants[0];
    return first ? { ...first.options } : {};
  });
  const [qty, setQty] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  const variant = variants.find((v) => optionNames.every((n) => v.options[n] === selected[n])) ?? variants[0];
  const available = variant ? variant.stock - variant.reserved : 0;

  const cover = images.find((i) => i.variant_id === variant?.id) ?? images[0];

  if (!variant) {
    return <p className="mt-6 text-gray-600">{t.out_of_stock}</p>;
  }

  return (
    <div className="mt-6 space-y-4">
      <p className="text-2xl font-semibold text-brand-700">{formatMVR(variant.price_laari)}</p>

      {optionNames.map((name) => {
        const values = [...new Set(variants.map((v) => v.options[name]).filter(Boolean))];
        return (
          <div key={name}>
            <label className="label" htmlFor={`opt-${name}`}>
              {name}
            </label>
            <select
              id={`opt-${name}`}
              className="input max-w-xs"
              value={selected[name] ?? ''}
              onChange={(e) => setSelected((s) => ({ ...s, [name]: e.target.value }))}
            >
              <option value="" disabled>
                {t.choose_option}
              </option>
              {values.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        );
      })}

      <p className={available > 0 ? 'text-sm text-brand-700' : 'text-sm text-red-600'}>{available > 0 ? t.in_stock : t.out_of_stock}</p>

      <div className="flex items-center gap-3">
        <label className="label mb-0" htmlFor="qty">
          {t.qty}
        </label>
        <input
          id="qty"
          type="number"
          min={1}
          max={Math.max(1, Math.min(99, available))}
          value={qty}
          onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
          className="input w-20"
          disabled={available === 0}
        />
      </div>

      <button
        type="button"
        className="btn-primary"
        disabled={available === 0}
        onClick={() => {
          addToCart({
            variantId: variant.id,
            productSlug,
            nameEn,
            nameDv,
            options: variant.options,
            priceLaari: variant.price_laari,
            image: cover?.path_400 ? publicUrl(cover.path_400) : null,
            qty: Math.min(qty, available),
          });
          setJustAdded(true);
          router.refresh();
          setTimeout(() => setJustAdded(false), 2000);
        }}
      >
        {t.add_to_cart}
      </button>
      {justAdded && (
        <p role="status" className="text-sm text-brand-700">
          {t.added}
        </p>
      )}
    </div>
  );
}
