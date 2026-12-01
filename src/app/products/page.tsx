import Link from 'next/link';
import Image from 'next/image';
import { getT, pick } from '@/i18n';
import { createClient } from '@/lib/supabase/server';
import { publicUrl, type ListingRow } from '@/lib/types';
import { formatMVR, mvrToLaari } from '@/lib/money';

export const revalidate = 30;

const PAGE_SIZE = 24;

interface Query {
  q?: string;
  category?: string;
  min?: string;
  max?: string;
  stock?: string;
  sort?: string;
  page?: string;
  facet?: string; // "OptionName|Value"
}

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const sp = await searchParams;
  const { t, lang } = await getT();
  const supabase = await createClient();

  const page = Math.max(1, Number(sp.page) || 1);
  const sort = ['newest', 'price_asc', 'price_desc', 'name'].includes(sp.sort ?? '') ? sp.sort! : 'newest';

  // One option filter at a time, submitted as "Name|Value". Empty means no filter.
  const sep = (sp.facet ?? '').indexOf('|');
  const optName = sep > 0 ? sp.facet!.slice(0, sep) : null;
  const optValue = sep > 0 ? sp.facet!.slice(sep + 1) || null : null;

  const [{ data: rows, error }, { data: categories }, { data: facets }] = await Promise.all([
    supabase.rpc('search_products', {
      p_q: sp.q || null,
      p_category: sp.category || null,
      p_min: sp.min ? mvrToLaari(sp.min) : null,
      p_max: sp.max ? mvrToLaari(sp.max) : null,
      p_in_stock: sp.stock === '1',
      p_opt_name: optValue ? optName : null,
      p_opt_value: optValue,
      p_sort: sort,
      p_limit: PAGE_SIZE,
      p_offset: (page - 1) * PAGE_SIZE,
    }),
    supabase.from('categories').select('id, name_en, name_dv').eq('active', true).order('sort_order'),
    supabase.rpc('option_facets'),
  ]);

  const products = (rows ?? []) as ListingRow[];
  const total = products[0]?.total_count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const facetNames: string[] = Array.from(new Set<string>((facets ?? []).map((f: { name: string }) => f.name)));

  const qs = (overrides: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const merged = { ...sp, ...overrides };
    for (const [k, v] of Object.entries(merged)) if (v) params.set(k, v);
    return `/products?${params.toString()}`;
  };

  return (
    <div className="grid gap-6 md:grid-cols-[220px_1fr]">
      <aside className="card h-fit p-4">
        <h2 className="mb-3 font-semibold">{t('filter_title')}</h2>
        <form method="get" className="space-y-4">
          <input type="hidden" name="q" defaultValue={sp.q ?? ''} />
          <div>
            <label className="label" htmlFor="category">
              {t('filter_category')}
            </label>
            <select id="category" name="category" defaultValue={sp.category ?? ''} className="input">
              <option value="">{t('all_categories')}</option>
              {(categories ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {pick(c, 'name', lang)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <span className="label">{t('filter_price')}</span>
            <div className="flex gap-2">
              <input name="min" defaultValue={sp.min ?? ''} placeholder={t('min')} inputMode="decimal" className="input" />
              <input name="max" defaultValue={sp.max ?? ''} placeholder={t('max')} inputMode="decimal" className="input" />
            </div>
          </div>
          {facetNames.length > 0 && (
            <div>
              <label className="label" htmlFor="facet">
                {facetNames.join(' / ')}
              </label>
              <select id="facet" name="facet" defaultValue={sp.facet ?? ''} className="input">
                <option value="">—</option>
                {facetNames.map((name) => (
                  <optgroup key={name} label={name}>
                    {(facets ?? [])
                      .filter((f: { name: string }) => f.name === name)
                      .map((f: { value: string }) => (
                        <option key={`${name}|${f.value}`} value={`${name}|${f.value}`}>
                          {f.value}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </div>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="stock" value="1" defaultChecked={sp.stock === '1'} />
            {t('in_stock_only')}
          </label>
          <div>
            <label className="label" htmlFor="sort">
              {t('sort')}
            </label>
            <select id="sort" name="sort" defaultValue={sort} className="input">
              <option value="newest">{t('sort_newest')}</option>
              <option value="price_asc">{t('sort_price_asc')}</option>
              <option value="price_desc">{t('sort_price_desc')}</option>
              <option value="name">{t('sort_name')}</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button className="btn-primary flex-1">{t('apply')}</button>
            <Link href="/products" className="btn-secondary flex-1 text-center">
              {t('reset')}
            </Link>
          </div>
        </form>
      </aside>

      <section>
        <form method="get" className="mb-4 flex gap-2 md:hidden">
          <input name="q" defaultValue={sp.q ?? ''} className="input" placeholder={t('search_placeholder')} />
          <button className="btn-primary shrink-0">{t('search_btn')}</button>
        </form>

        {error && <p role="alert" className="text-red-600">{t('err_generic')}</p>}
        {products.length === 0 ? (
          <p className="text-gray-600">{t('no_results')}</p>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {products.map((p) => {
              const img = publicUrl(p.cover_800 ?? p.cover_400);
              return (
                <Link key={p.id} href={`/products/${p.slug}`} className="card overflow-hidden hover:border-brand-400">
                  <div className="relative aspect-square bg-gray-100">
                    {img && <Image src={img} alt={lang === 'dv' ? p.name_dv || p.name_en : p.name_en} fill sizes="(max-width: 640px) 50vw, 25vw" className="object-cover" />}
                  </div>
                  <div className="p-3">
                    <p className="truncate text-sm font-medium">{lang === 'dv' ? p.name_dv || p.name_en : p.name_en}</p>
                    <p className="text-sm text-brand-700">
                      {p.min_price === p.max_price ? formatMVR(p.min_price) : `${t('from_price')} ${formatMVR(p.min_price)}`}
                    </p>
                    <p className="text-xs text-gray-500">{p.available > 0 ? t('in_stock') : t('out_of_stock')}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <nav className="mt-6 flex justify-center gap-2" aria-label="Pagination">
            <Link aria-disabled={page <= 1} className={`btn-secondary ${page <= 1 ? 'pointer-events-none opacity-40' : ''}`} href={qs({ page: String(page - 1) })}>
              {t('prev')}
            </Link>
            <span className="self-center text-sm text-gray-600">
              {page} / {totalPages}
            </span>
            <Link aria-disabled={page >= totalPages} className={`btn-secondary ${page >= totalPages ? 'pointer-events-none opacity-40' : ''}`} href={qs({ page: String(page + 1) })}>
              {t('next')}
            </Link>
          </nav>
        )}
      </section>
    </div>
  );
}
