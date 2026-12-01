import Link from 'next/link';
import { requireStaff } from '@/lib/staff';
import { can } from '@/lib/rbac';
import { formatMVR } from '@/lib/money';

interface Stats {
  revenue_laari: number;
  delivered_revenue_laari: number;
  aov_laari: number;
  awaiting_review: number;
  orders_by_status: Record<string, number>;
  daily: { day: string; revenue_laari: number; orders: number }[];
  top_products: { name: string; units: number; revenue_laari: number }[];
}

const RANGES: Record<string, { label: string; days: number }> = {
  today: { label: 'Today', days: 1 },
  '7': { label: 'Last 7 days', days: 7 },
  '30': { label: 'Last 30 days', days: 30 },
  '90': { label: 'Last 90 days', days: 90 },
};

function parseRange(sp: { range?: string; from?: string; to?: string }): { from: Date; to: Date; key: string } {
  const now = new Date();
  const dayMs = 86_400_000;
  if (sp.range === 'custom' && sp.from && sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) {
    // Maldives time (UTC+5): midnight local = 19:00 UTC the day before.
    const from = new Date(`${sp.from}T00:00:00+05:00`);
    const to = new Date(new Date(`${sp.to}T00:00:00+05:00`).getTime() + dayMs);
    if (!Number.isNaN(from.getTime()) && !Number.isNaN(to.getTime()) && to > from) return { from, to, key: 'custom' };
  }
  const key = sp.range && RANGES[sp.range] ? sp.range : '30';
  const start = new Date(now.getTime() + 5 * 3_600_000);
  start.setUTCHours(0, 0, 0, 0);
  const from = new Date(start.getTime() - 5 * 3_600_000 - (RANGES[key].days - 1) * dayMs);
  return { from, to: new Date(now.getTime() + dayMs), key };
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string; e?: string }> }) {
  const sp = await searchParams;
  const { supabase, staff } = await requireStaff();

  if (!can(staff.role, 'dashboard.view')) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold">Welcome, {staff.fullName || staff.email}</h1>
        <p className="mt-2 text-gray-600">Use the menu above to manage your area.</p>
        {sp.e === 'forbidden' && <p className="mt-2 text-sm text-amber-700">You do not have permission to open that page.</p>}
      </div>
    );
  }

  const range = parseRange(sp);
  const [{ data, error }, { data: lowStock }, { data: recent }] = await Promise.all([
    supabase.rpc('dashboard_stats', { p_from: range.from.toISOString(), p_to: range.to.toISOString() }),
    supabase.from('low_stock_variants').select('*').order('available').limit(8),
    can(staff.role, 'orders.view')
      ? supabase.from('orders').select('order_no, status, total_laari, customer_name, created_at, id').order('created_at', { ascending: false }).limit(10)
      : Promise.resolve({ data: [] as { id: string; order_no: string; status: string; total_laari: number; customer_name: string; created_at: string }[] }),
  ]);
  const stats = data as Stats | null;
  if (error || !stats) return <p role="alert" className="text-red-600">Could not load the dashboard.</p>;

  const maxRevenue = Math.max(1, ...stats.daily.map((d) => d.revenue_laari));
  const fmtDay = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <form className="flex flex-wrap items-end gap-2 text-sm" method="get">
          <select name="range" defaultValue={range.key} className="input w-auto">
            {Object.entries(RANGES).map(([k, r]) => (
              <option key={k} value={k}>{r.label}</option>
            ))}
            <option value="custom">Custom range</option>
          </select>
          <input type="date" name="from" defaultValue={sp.from} className="input w-auto" aria-label="From" />
          <input type="date" name="to" defaultValue={sp.to} className="input w-auto" aria-label="To" />
          <button className="btn-primary">Apply</button>
        </form>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total revenue" value={formatMVR(stats.revenue_laari)} note="Approved + delivered orders" />
        <Stat label="Delivered revenue" value={formatMVR(stats.delivered_revenue_laari)} />
        <Stat label="Average order value" value={formatMVR(stats.aov_laari)} />
        <Stat label="Slips awaiting review" value={String(stats.awaiting_review)} href="/admin/orders?status=slip_uploaded" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-3 font-semibold">Orders by status</h2>
          <ul className="space-y-1 text-sm">
            {['pending', 'slip_uploaded', 'approved', 'delivered', 'rejected'].map((s) => (
              <li key={s} className="flex justify-between">
                <span className="capitalize">{s.replace('_', ' ')}</span>
                <span className="font-medium">{stats.orders_by_status[s] ?? 0}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-5">
          <h2 className="mb-3 font-semibold">Revenue by day</h2>
          {stats.daily.length === 0 ? (
            <p className="text-sm text-gray-500">No orders in this range.</p>
          ) : (
            <svg viewBox={`0 0 ${Math.max(stats.daily.length * 28, 280)} 140`} role="img" aria-label="Revenue by day bar chart" className="w-full">
              {stats.daily.map((d, i) => {
                const h = (d.revenue_laari / maxRevenue) * 100;
                return (
                  <g key={d.day}>
                    <rect x={i * 28 + 4} y={110 - h} width={20} height={Math.max(h, 1)} rx={3} className="fill-brand-500">
                      <title>{`${fmtDay(d.day)}: ${formatMVR(d.revenue_laari)} (${d.orders} orders)`}</title>
                    </rect>
                    {(stats.daily.length <= 14 || i % 3 === 0) && (
                      <text x={i * 28 + 14} y={128} textAnchor="middle" fontSize="9" className="fill-gray-500">{fmtDay(d.day)}</text>
                    )}
                  </g>
                );
              })}
            </svg>
          )}
        </section>

        <section className="card p-5">
          <h2 className="mb-3 font-semibold">Top products</h2>
          {stats.top_products.length === 0 ? (
            <p className="text-sm text-gray-500">No sales in this range.</p>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-gray-500"><th>Product</th><th className="text-right">Units</th><th className="text-right">Revenue</th></tr></thead>
              <tbody>
                {stats.top_products.map((p) => (
                  <tr key={p.name} className="border-t"><td className="py-1">{p.name}</td><td className="text-right">{p.units}</td><td className="text-right">{formatMVR(p.revenue_laari)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card p-5">
          <h2 className="mb-3 font-semibold">Low stock</h2>
          {!lowStock || lowStock.length === 0 ? (
            <p className="text-sm text-gray-500">Nothing is running low.</p>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-gray-500"><th>SKU</th><th>Product</th><th className="text-right">Available</th></tr></thead>
              <tbody>
                {lowStock.map((v) => (
                  <tr key={v.variant_id} className="border-t">
                    <td className="py-1 font-mono text-xs">{v.sku}</td>
                    <td><Link className="hover:underline" href={`/admin/products/${v.product_id}`}>{v.name_en}</Link></td>
                    <td className={`text-right ${v.available <= 0 ? 'text-red-600' : 'text-amber-700'}`}>{v.available}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      {recent && recent.length > 0 && (
        <section className="card p-5">
          <h2 className="mb-3 font-semibold">Recent orders</h2>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500"><th>Order</th><th>Customer</th><th>Status</th><th className="text-right">Total</th></tr></thead>
            <tbody>
              {recent.map((o) => (
                <tr key={o.id} className="border-t">
                  <td className="py-1"><Link className="text-brand-700 hover:underline" href={`/admin/orders/${o.id}`}>{o.order_no}</Link></td>
                  <td>{o.customer_name}</td>
                  <td className="capitalize">{o.status.replace('_', ' ')}</td>
                  <td className="text-right">{formatMVR(o.total_laari)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

function Stat({ label, value, note, href }: { label: string; value: string; note?: string; href?: string }) {
  const body = (
    <div className="card p-4">
      <p className="text-sm text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {note && <p className="mt-1 text-xs text-gray-400">{note}</p>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}
