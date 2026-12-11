import Link from 'next/link';
import Image from 'next/image';
import { getT, pick } from '@/i18n';
import { createClient } from '@/lib/supabase/server';
import { publicUrl } from '@/lib/types';
import { formatMVR } from '@/lib/money';

export const revalidate = 60;

export default async function HomePage() {
  const { t, lang } = await getT();
  const supabase = await createClient();

  const [{ data: categories }, { data: products }] = await Promise.all([
    supabase.from('categories').select('id, slug, name_en, name_dv, image_path').eq('active', true).is('parent_id', null).order('sort_order').limit(8),
    supabase.rpc('search_products', { p_sort: 'newest', p_limit: 8 }),
  ]);

  return (
    <div className="space-y-10">
      <section className="rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 px-6 py-12 text-white">
        <h1 className="text-3xl font-bold">{t('home_title')}</h1>
        <p className="mt-2 max-w-xl text-brand-50">{t('home_sub')}</p>
        <form action="/products" className="mt-6 flex max-w-md gap-2">
          <input name="q" className="input bg-white" placeholder={t('search_placeholder')} aria-label={t('search_placeholder')} />
          <button className="btn-secondary shrink-0">{t('search_btn')}</button>
        </form>
      </section>

      {categories && categories.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">{t('categories')}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {categories.map((c) => (
              <Link key={c.id} href={`/products?category=${c.id}`} className="card flex flex-col items-center gap-2 p-4 text-center hover:border-brand-400">
                {publicUrl(c.image_path) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={publicUrl(c.image_path) ?? ''} alt="" className="h-14 w-14 rounded-full object-cover" />
                ) : (
                  <div className="h-14 w-14 rounded-full bg-brand-50" aria-hidden />
                )}
                <span className="text-sm font-medium">{pick(c, 'name', lang)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t('new_arrivals')}</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
          {(products ?? []).map((p) => {
            const img = publicUrl(p.cover_800);
            return (
              <Link key={p.id} href={`/products/${p.slug}`} className="card overflow-hidden hover:border-brand-400">
                <div className="relative aspect-square bg-gray-100">
                  {img && <Image src={img} alt={pick(p, 'name', lang)} fill sizes="(max-width: 640px) 50vw, 25vw" className="object-cover" />}
                </div>
                <div className="p-3">
                  <p className="truncate text-sm font-medium">{pick(p, 'name', lang)}</p>
                  <p className="text-sm text-brand-700">
                    {t('from_price')} {formatMVR(p.min_price)}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
