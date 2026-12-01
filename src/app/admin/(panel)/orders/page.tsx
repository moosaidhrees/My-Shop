import Link from 'next/link';
import { requireStaff } from '@/lib/staff';
import { can } from '@/lib/rbac';
import { formatMVR } from '@/lib/money';
import { ORDER_STATUSES } from '@/lib/types';
import { sanitizeSearch } from '@/lib/validation';

const PAGE = 25;

interface Q { status?: string; q?: string; from?: string; to?: string; island?: string; page?: string }

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<Q> }) {
  const sp = await searchParams;
  const { supabase, staff } = await requireStaff('orders.view');
  const page = Math.max(1, Number(sp.page) || 1);

  let query = supabase
    .from('orders')
    .select('id, order_no, status, customer_name, phone, atoll, island, total_laari, created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);

  if (sp.status && (ORDER_STATUSES as string[]).includes(sp.status)) query = query.eq('status', sp.status);
  if (sp.island) query = query.ilike('island', `%${sanitizeSearch(sp.island)}%`);
  if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) query = query.gte('created_at', `${sp.from}T00:00:00+05:00`);
  if (sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) query = query.lt('created_at', new Date(new Date(`${sp.to}T00:00:00+05:00`).getTime() + 86_400_000).toISOString());
  if (sp.q) {
    const term = sanitizeSearch(sp.q);
    if (term) query = query.or(`order_no.ilike.%${term}%,customer_name.ilike.%${term}%,phone.ilike.%${term}%,email.ilike.%${term}%`);
  }

  const { data: orders, count } = await query;
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const params = (o: Record<string, string>) => {
    const u = new URLSearchParams();
    Object.entries({ ...sp, ...o }).forEach(([k, v]) => v && u.set(k, v));
    return u.toString();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Orders</h1>
        {can(staff.role, 'orders.export') && (
          <a className="btn-secondary" href={`/admin/orders/export?${params({ page: '' })}`}>Export CSV</a>
        )}
      </div>

      <form className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6" method="get">
        <input name="q" defaultValue={sp.q} placeholder="Order no, name, phone, email" className="input lg:col-span-2" />
        <select name="status" defaultValue={sp.status ?? ''} className="input">
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
        </select>
        <input name="island" defaultValue={sp.island} placeholder="Island" className="input" />
        <input type="date" name="from" defaultValue={sp.from} className="input" aria-label="From date" />
        <input type="date" name="to" defaultValue={sp.to} className="input" aria-label="To date" />
        <button className="btn-primary sm:col-span-2 lg:col-span-6 lg:w-fit">Filter</button>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr><th className="p-3">Order</th><th>Date</th><th>Customer</th><th>Delivery</th><th>Status</th><th className="pe-3 text-right">Total</th></tr>
          </thead>
          <tbody>
            {(orders ?? []).map((o) => (
              <tr key={o.id} className="border-t">
                <td className="p-3"><Link className="font-medium text-brand-700 hover:underline" href={`/admin/orders/${o.id}`}>{o.order_no}</Link></td>
                <td>{new Date(o.created_at).toLocaleDateString('en-GB', { timeZone: 'Indian/Maldives' })}</td>
                <td>{o.customer_name}<span className="block text-xs text-gray-500">{o.phone}</span></td>
                <td>{o.atoll}{o.island ? ` – ${o.island}` : ''}</td>
                <td className="capitalize">{o.status.replace('_', ' ')}</td>
                <td className="pe-3 text-right">{formatMVR(o.total_laari)}</td>
              </tr>
            ))}
            {(!orders || orders.length === 0) && <tr><td colSpan={6} className="p-6 text-center text-gray-500">No orders found.</td></tr>}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
          {page > 1 && <Link className="btn-secondary" href={`/admin/orders?${params({ page: String(page - 1) })}`}>Previous</Link>}
          <span>{page} / {totalPages}</span>
          {page < totalPages && <Link className="btn-secondary" href={`/admin/orders?${params({ page: String(page + 1) })}`}>Next</Link>}
        </nav>
      )}
    </div>
  );
}
