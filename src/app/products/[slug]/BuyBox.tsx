'use client';
import { useMemo, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { addToCart } from '@/lib/cart';
import { formatMVR } from '@/lib/money';
import { publicUrl, type ProductImage, type Variant } from '@/lib/types';

const LABELS = [
  'choose_option',
  'qty',
  'add_to_cart',
  'added',
  'in_stock',
  'out_of_stock',
  'buy_now',
  'about_item',
  'delivery_note',
  'mrp',
] as const;

interface Props {
  productSlug: string;
  nameEn: string;
  nameDv: string;
  title: string;
  description: string;
  lang: 'en' | 'dv';
  variants: Variant[];
  images: ProductImage[];
  t: Record<(typeof LABELS)[number], string>;
}

/** Amazon-style product view: thumbnails + big image, details, and a buy box. */
export function ProductView({ productSlug, nameEn, nameDv, title, description, lang, variants, images, t }: Props) {
  const router = useRouter();
  const optionNames = useMemo(() => [...new Set(variants.flatMap((v) => Object.keys(v.options)))], [variants]);
  const [selected, setSelected] = useState<Record<string, string>>(() => {
    const first = variants[0];
    return first ? { ...first.options } : {};
  });
  const [qty, setQty] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const variant = variants.find((v) => optionNames.every((n) => v.options[n] === selected[n])) ?? variants[0];
  const available = variant ? variant.stock - variant.reserved : 0;

  const active = images[activeIdx] ?? images[0];
  const cartImage = images.find((i) => i.variant_id === variant?.id) ?? images[0];
  const alt = (img: ProductImage) => (lang === 'dv' ? img.alt_dv || img.alt_en : img.alt_en) || title;

  const onSale = !!variant && variant.compare_at_laari !== null && variant.compare_at_laari > variant.price_laari;
  const pct = onSale && variant ? Math.round((1 - variant.price_laari / (variant.compare_at_laari as number)) * 100) : 0;

  function add() {
    if (!variant) return;
    addToCart({
      variantId: variant.id,
      productSlug,
      nameEn,
      nameDv,
      options: variant.options,
      priceLaari: variant.price_laari,
      image: cartImage?.path_400 ? publicUrl(cartImage.path_400) : null,
      qty: Math.min(qty, available),
    });
  }

  const priceBlock = variant && (
    <div className="flex flex-wrap items-baseline gap-3">
      {onSale && <span className="text-2xl font-light text-red-600">-{pct}%</span>}
      <span className="text-3xl font-semibold text-gray-900">{formatMVR(variant.price_laari)}</span>
      {onSale && (
        <span className="text-sm text-gray-500">
          {t.mrp}: <s>{formatMVR(variant.compare_at_laari as number)}</s>
        </span>
      )}
    </div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_280px]">
      {/* Gallery: thumbnails + big image */}
      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        {images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto sm:flex-col sm:overflow-visible">
            {images.slice(0, 8).map((img, i) => (
              <button
                key={img.id}
                type="button"
                aria-label={`${i + 1}`}
                onMouseEnter={() => setActiveIdx(i)}
                onFocus={() => setActiveIdx(i)}
                onClick={() => setActiveIdx(i)}
                className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-gray-100 ${
                  i === activeIdx ? 'ring-2 ring-brand-600' : 'ring-1 ring-gray-200 hover:ring-brand-400'
                }`}
              >
                <Image src={publicUrl(img.path_400) ?? ''} alt={alt(img)} fill sizes="64px" className="object-cover" />
              </button>
            ))}
          </div>
        )}
        <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-white ring-1 ring-gray-200">
          {active && (
            <Image
              src={publicUrl(active.path_1600) ?? ''}
              alt={alt(active)}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 45vw"
              className="object-contain"
            />
          )}
        </div>
      </div>

      {/* Details */}
      <div>
        <h1 className="text-2xl font-semibold leading-snug">{title}</h1>
        <hr className="my-3 border-gray-200" />
        {priceBlock}

        {optionNames.map((name) => {
          const values = [...new Set(variants.map((v) => v.options[name]).filter(Boolean))];
          return (
            <div key={name} className="mt-5">
              <p className="mb-2 text-sm font-medium text-gray-700">
                {name}: <span className="font-semibold text-gray-900">{selected[name]}</span>
              </p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={name}>
                {values.map((v) => {
                  const on = selected[name] === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setSelected((s) => ({ ...s, [name]: v }))}
                      className={`rounded-lg border px-3 py-1.5 text-sm ${
                        on ? 'border-brand-600 bg-brand-50 font-semibold text-brand-800 ring-1 ring-brand-600' : 'border-gray-300 bg-white hover:border-brand-400'
                      }`}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {description && (
          <>
            <hr className="my-5 border-gray-200" />
            <h2 className="mb-2 font-semibold">{t.about_item}</h2>
            <p className="whitespace-pre-line text-gray-700">{description}</p>
          </>
        )}
      </div>

      {/* Buy box */}
      <aside className="card h-fit space-y-4 p-4 lg:sticky lg:top-4">
        {variant ? (
          <>
            {priceBlock}
            <p className="text-sm text-gray-600">{t.delivery_note}</p>
            <p className={available > 0 ? 'text-lg font-medium text-brand-700' : 'text-lg font-medium text-red-600'}>
              {available > 0 ? t.in_stock : t.out_of_stock}
            </p>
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
              className="btn w-full rounded-full bg-amber-400 text-gray-900 hover:bg-amber-500"
              disabled={available === 0}
              onClick={() => {
                add();
                setJustAdded(true);
                router.refresh();
                setTimeout(() => setJustAdded(false), 2000);
              }}
            >
              {t.add_to_cart}
            </button>
            <button
              type="button"
              className="btn w-full rounded-full bg-orange-500 text-white hover:bg-orange-600"
              disabled={available === 0}
              onClick={() => {
                add();
                router.push('/cart');
              }}
            >
              {t.buy_now}
            </button>
            {justAdded && (
              <p role="status" className="text-sm text-brand-700">
                {t.added}
              </p>
            )}
          </>
        ) : (
          <p className="text-gray-600">{t.out_of_stock}</p>
        )}
      </aside>
    </div>
  );
}
