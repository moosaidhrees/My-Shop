import Link from 'next/link';
import { requireStaff } from '@/lib/staff';
import { can } from '@/lib/rbac';
import { formatMVR } from '@/lib/money';
import { sanitizeSearch } from '@/lib/validation';
import { getT, pick } from '@/i18n';

const PAGE = 25;

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const sp = await searchParams;
  const { lang } = await getT();
  const { supabase, staff } = await requireStaff('products.view');
  const page = Math.max(1, Number(sp.page) || 1);

  let query = supabase
    .from('products')
    .select('id, name_en, name_dv, slug, status, categories(name_en, name_dv), variants(price_laari, stock, reserved, active)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (sp.status && ['draft', 'active', 'archived'].includes(sp.status)) query = query.eq('status', sp.status);
  if (sp.q) {
    const term = sanitizeSearch(sp.q);
    if (term) query = query.or(`name_en.ilike.%${term}%,name_dv.ilike.%${term}%`);
  }
  const { data: products, count } = await query;
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Products</h1>
        {can(staff.role, 'products.manage') && <Link className="btn-primary" href="/admin/products/new">New product</Link>}
      </div>

      <form className="card flex flex-wrap gap-3 p-4" method="get">
        <input name="q" defaultValue={sp.q} placeholder="Search by name" className="input max-w-xs" />
        <select name="status" defaultValue={sp.status ?? ''} className="input w-auto">
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </select>
        <button className="btn-primary">Filter</button>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr><th className="p-3">Product</th><th>Category</th><th>Status</th><th>Price</th><th className="pe-3 text-right">Available</th></tr>
          </thead>
          <tbody>
            {(products ?? []).map((p) => {
              const vars = (p.variants ?? []).filter((v) => v.active);
              const prices = vars.map((v) => v.price_laari);
              const available = vars.reduce((s, v) => s + (v.stock - v.reserved), 0);
              const cat = Array.isArray(p.categories) ? p.categories[0] : p.categories;
              return (
                <tr key={p.id} className="border-t">
                  <td className="p-3"><Link className="font-medium text-brand-700 hover:underline" href={`/admin/products/${p.id}`}>{pick(p, 'name', lang)}</Link></td>
                  <td>{cat ? pick(cat, 'name', lang) : '—'}</td>
                  <td className="capitalize">{p.status}</td>
                  <td>{prices.length ? (Math.min(...prices) === Math.max(...prices) ? formatMVR(prices[0]) : `${formatMVR(Math.min(...prices))} – ${formatMVR(Math.max(...prices))}`) : '—'}</td>
                  <td className={`pe-3 text-right ${available <= 0 ? 'text-red-600' : ''}`}>{available}</td>
                </tr>
              );
            })}
            {(!products || products.length === 0) && <tr><td colSpan={5} className="p-6 text-center text-gray-500">No products yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
          {page > 1 && <Link className="btn-secondary" href={`/admin/products?q=${sp.q ?? ''}&status=${sp.status ?? ''}&page=${page - 1}`}>Previous</Link>}
          <span>{page} / {totalPages}</span>
          {page < totalPages && <Link className="btn-secondary" href={`/admin/products?q=${sp.q ?? ''}&status=${sp.status ?? ''}&page=${page + 1}`}>Next</Link>}
        </nav>
      )}
    </div>
  );
}
