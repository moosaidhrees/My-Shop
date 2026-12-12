import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireStaff } from '@/lib/staff';
import { can } from '@/lib/rbac';
import { getT, pick } from '@/i18n';
import { updateProductAction, saveVariantAction, duplicateProductAction } from '@/actions/admin-products';
import { ProductForm } from '../ProductForm';
import { VariantRow, StockForm } from './VariantControls';
import { ImageManager } from './ImageManager';
import { ArchiveButton } from './ArchiveButton';
import type { Product, ProductImage, Variant } from '@/lib/types';

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, staff } = await requireStaff('products.view');
  const manage = can(staff.role, 'products.manage');
  const { lang } = await getT();

  const [{ data: product }, { data: variants }, { data: images }, { data: categories }] = await Promise.all([
    supabase.from('products').select('*').eq('id', id).maybeSingle(),
    supabase.from('variants').select('*').eq('product_id', id).order('position').order('created_at'),
    supabase.from('product_images').select('*').eq('product_id', id).order('position'),
    supabase.from('categories').select('id, name_en, name_dv, parent_id').order('sort_order'),
  ]);
  if (!product) notFound();
  const p = product as Product;
  const vars = (variants ?? []) as Variant[];
  const { data: movements } = vars.length
    ? await supabase
        .from('stock_movements')
        .select('id, kind, delta, reason, created_at, variant_id')
        .in('variant_id', vars.map((v) => v.id))
        .order('created_at', { ascending: false })
        .limit(15)
    : { data: [] as { id: string; kind: string; delta: number; reason: string; created_at: string; variant_id: string }[] };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href="/admin/products" className="text-sm text-brand-700 hover:underline">← Products</Link>
          <h1 className="text-2xl font-bold">{pick(p, 'name', lang)}</h1>
        </div>
        {manage && (
          <div className="flex gap-2">
            <form action={duplicateProductAction.bind(null, p.id)}><button className="btn-secondary px-3 py-1 text-sm">Duplicate</button></form>
            <ArchiveButton productId={p.id} archived={p.status === 'archived'} />
          </div>
        )}
      </div>

      {manage ? (
        <ProductForm action={updateProductAction.bind(null, p.id)} product={p} categories={(categories ?? []).map((c) => ({ ...c, name_en: pick(c, 'name', lang) }))} submitLabel="Save product" />
      ) : (
        <div className="card p-5 text-sm text-gray-600">You can view this product but not change it.</div>
      )}

      <section className="card space-y-4 p-5">
        <h2 className="font-semibold">Variants, prices and stock</h2>
        <p className="text-xs text-gray-500">Options format: <code>Size: M, Colour: Red</code>. Prices are in MVR. A product with no options still needs one variant.</p>
        {vars.map((v) => (
          <VariantRow key={v.id} productId={p.id} variant={v} canManage={manage} action={saveVariantAction.bind(null, p.id, v.id)} />
        ))}
        {manage && (
          <details className="rounded-lg border border-dashed p-3">
            <summary className="cursor-pointer text-sm font-medium text-brand-700">Add a variant</summary>
            <div className="mt-3">
              <VariantRow productId={p.id} variant={null} canManage action={saveVariantAction.bind(null, p.id, null)} />
            </div>
          </details>
        )}
      </section>

      {manage && vars.length > 0 && (
        <section className="card space-y-3 p-5">
          <h2 className="font-semibold">Adjust stock</h2>
          <StockForm productId={p.id} variants={vars.map((v) => ({ id: v.id, label: `${v.sku} (${Object.values(v.options).join(' / ') || 'default'}) — on hand ${v.stock}, reserved ${v.reserved}` }))} />
          {movements && movements.length > 0 && (
            <ul className="divide-y text-sm">
              {movements.map((m) => (
                <li key={m.id} className="flex justify-between py-1">
                  <span><span className="capitalize">{m.kind}</span> {m.delta > 0 ? '+' : ''}{m.delta}{m.reason && <span className="text-gray-500"> · {m.reason}</span>}</span>
                  <time className="text-xs text-gray-500">{new Date(m.created_at).toLocaleString('en-GB', { timeZone: 'Indian/Maldives' })}</time>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <ImageManager productId={p.id} images={(images ?? []) as ProductImage[]} variants={vars.map((v) => ({ id: v.id, label: v.sku }))} canManage={manage} />
    </div>
  );
}
