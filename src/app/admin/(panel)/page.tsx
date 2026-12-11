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
  '7': { label: '7 days', days: 7 },
  '30': { label: '30 days', days: 30 },
};

const MV_MS = 5 * 3_600_000; // Maldives time is UTC+5
const mvDate = (d: Date) => new Date(d.getTime() + MV_MS).toISOString().slice(0, 10);

function dayList(fromKey: string, toKey: string): string[] {
  const out: string[] = [];
  const end = Date.parse(`${toKey}T00:00:00Z`);
  for (let t = Date.parse(`${fromKey}T00:00:00Z`), i = 0; t <= end && i < 92; t += 86_400_000, i++) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800',
  slip_uploaded: 'bg-blue-100 text-blue-800',
  approved: 'bg-emerald-100 text-emerald-800',
  delivered: 'bg-gray-200 text-gray-800',
  rejected: 'bg-red-100 text-red-800',
};
const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending',
  slip_uploaded: 'Slip Uploaded',
  approved: 'Approved',
  delivered: 'Delivered',
  rejected: 'Rejected',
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
  const canOrders = can(staff.role, 'orders.view');
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  const [{ data, error }, { data: lowStock }, { data: recent }, { count: newCustomers }, { count: noSlip }, { data: catOrders }, { data: cats }] = await Promise.all([
    supabase.rpc('dashboard_stats', { p_from: range.from.toISOString(), p_to: range.to.toISOString() }),
    supabase.from('low_stock_variants').select('*').order('available').limit(200),
    canOrders
      ? supabase.from('orders').select('order_no, status, total_laari, customer_name, created_at, id').order('created_at', { ascending: false }).limit(10)
      : Promise.resolve({ data: [] as { id: string; order_no: string; status: string; total_laari: number; customer_name: string; created_at: string }[] }),
    supabase.from('customer_profiles').select('user_id', { count: 'exact', head: true }).gte('created_at', range.from.toISOString()).lt('created_at', range.to.toISOString()),
    canOrders ? supabase.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'pending').lt('created_at', dayAgo) : Promise.resolve({ count: 0 }),
    canOrders
      ? supabase
          .from('orders')
          .select('order_items(qty, unit_price_laari, variants(products(category_id)))')
          .in('status', ['approved', 'delivered'])
          .gte('created_at', range.from.toISOString())
          .lt('created_at', range.to.toISOString())
          .limit(1000)
      : Promise.resolve({ data: [] }),
    supabase.from('categories').select('id, name_en'),
  ]);
  const stats = data as Stats | null;
  if (error || !stats) return <p role="alert" className="text-red-600">Could not load the dashboard.</p>;

  const totalOrders = Object.values(stats.orders_by_status).reduce((a, b) => a + b, 0);
  const paidOrders = (stats.orders_by_status.approved ?? 0) + (stats.orders_by_status.delivered ?? 0);
  const outOfStock = (lowStock ?? []).filter((v) => v.available <= 0).length;
  const lowCount = (lowStock ?? []).length - outOfStock;

  // Every day in the range (including empty ones), so the charts show the full period.
  const fromKey = mvDate(range.from);
  const toKey = range.key === 'custom' && sp.to ? sp.to : mvDate(new Date());
  const days = dayList(fromKey, toKey);
  const byDay = new Map<string, Stats['daily'][number]>();
  for (const d of stats.daily) byDay.set(String(d.day).slice(0, 10), d);
  const revenueSeries = days.map((d) => byDay.get(d)?.revenue_laari ?? 0);
  const orderSeries = days.map((d) => byDay.get(d)?.orders ?? 0);

  // Revenue by category (approved + delivered orders in the range).
  const catName = new Map<string, string>();
  for (const c of (cats ?? []) as { id: string; name_en: string }[]) catName.set(c.id, c.name_en);
  const catTotals = new Map<string, number>();
  for (const o of (catOrders ?? []) as { order_items?: { qty: number; unit_price_laari: number; variants?: unknown }[] }[]) {
    for (const it of o.order_items ?? []) {
      const v = (Array.isArray(it.variants) ? it.variants[0] : it.variants) as { products?: unknown } | null | undefined;
      const pr = (Array.isArray(v?.products) ? (v?.products as unknown[])[0] : v?.products) as { category_id?: string | null } | null | undefined;
      const name = (pr?.category_id && catName.get(pr.category_id)) || 'Uncategorised';
      catTotals.set(name, (catTotals.get(name) ?? 0) + it.qty * it.unit_price_laari);
    }
  }
  const catRows = [...catTotals.entries()].sort((a, b) => b[1] - a[1]);
  const catMax = Math.max(1, ...catRows.map((r) => r[1]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <div className="flex flex-wrap items-end gap-2 text-sm">
          {Object.entries(RANGES).map(([k, r]) => (
            <Link
              key={k}
              href={`/admin?range=${k}`}
              className={`rounded-lg border px-4 py-2 font-medium ${range.key === k ? 'border-brand-700 bg-brand-700 text-white' : 'border-gray-300 bg-white hover:bg-gray-50'}`}
            >
              {r.label}
            </Link>
          ))}
          <form className="flex flex-wrap items-end gap-2" method="get">
            <input type="hidden" name="range" value="custom" />
            <label className="text-xs text-gray-600">
              From
              <input type="date" name="from" defaultValue={sp.from ?? fromKey} className="input mt-1 w-auto" />
            </label>
            <label className="text-xs text-gray-600">
              To
              <input type="date" name="to" defaultValue={sp.to ?? toKey} className="input mt-1 w-auto" />
            </label>
            <button className="btn-secondary">Apply</button>
          </form>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total revenue" value={formatMVR(stats.revenue_laari)} note="Approved + delivered orders" />
        <Stat label="Orders" value={String(totalOrders)} note={`${paidOrders} paid`} href="/admin/orders" />
        <Stat label="Average order value" value={formatMVR(stats.aov_laari)} />
        <Stat label="New customers" value={String(newCustomers ?? 0)} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Awaiting review" value={String(stats.awaiting_review)} note="Slips to check" href="/admin/orders?status=slip_uploaded" warn={stats.awaiting_review > 0} />
        <Stat label="No slip after 24 h" value={String(noSlip ?? 0)} href="/admin/orders?status=pending" warn={(noSlip ?? 0) > 0} />
        <Stat label="Low stock variants" value={String(lowCount)} href="/admin/products" warn={lowCount > 0} />
        <Stat label="Out of stock variants" value={String(outOfStock)} href="/admin/products" warn={outOfStock > 0} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-3 font-semibold">Revenue per day</h2>
          <DayBars days={days} values={revenueSeries} label={(d, v) => `${fmtDay(d)}: ${formatMVR(v)}`} />
        </section>
        <section className="card p-5">
          <h2 className="mb-3 font-semibold">Orders per day</h2>
          <DayBars days={days} values={orderSeries} label={(d, v) => `${fmtDay(d)}: ${v} order${v === 1 ? '' : 's'}`} />
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <section className="card p-5">
          <h2 className="mb-3 font-semibold">Orders by status</h2>
          <ul className="space-y-2 text-sm">
            {['pending', 'slip_uploaded', 'approved', 'delivered', 'rejected'].map((st) => (
              <li key={st} className="flex items-center justify-between">
                <Link href={`/admin/orders?status=${st}`} className={`rounded-full px-3 py-0.5 text-xs font-medium ${STATUS_STYLE[st]}`}>
                  {STATUS_LABEL[st]}
                </Link>
                <span className="font-medium">{stats.orders_by_status[st] ?? 0}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-5">
          <h2 className="mb-3 font-semibold">Revenue by category</h2>
          {catRows.length === 0 ? (
            <p className="text-sm text-gray-500">No paid orders in this period.</p>
          ) : (
            <ul className="space-y-3 text-sm">
              {catRows.map(([name, total]) => (
                <li key={name}>
                  <div className="flex justify-between">
                    <span>{name}</span>
                    <span className="font-medium">{formatMVR(total)}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-gray-100">
                    <div className="h-2 rounded-full bg-brand-500" style={{ width: `${Math.max(2, (total / catMax) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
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
                {lowStock.slice(0, 8).map((v) => (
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
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Recent orders</h2>
            <Link href="/admin/orders" className="text-sm text-brand-700 hover:underline">View all orders →</Link>
          </div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500"><th>Order</th><th>Customer</th><th>Status</th><th className="text-right">Total</th></tr></thead>
            <tbody>
              {recent.map((o) => (
                <tr key={o.id} className="border-t">
                  <td className="py-1"><Link className="text-brand-700 hover:underline" href={`/admin/orders/${o.id}`}>{o.order_no}</Link></td>
                  <td>{o.customer_name}</td>
                  <td><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[o.status] ?? ''}`}>{STATUS_LABEL[o.status] ?? o.status}</span></td>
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

const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });

/** Simple bar chart with one bar per day in the range; empty days show as a thin baseline. */
function DayBars({ days, values, label }: { days: string[]; values: number[]; label: (day: string, value: number) => string }) {
  const W = 400;
  const H = 150;
  const max = Math.max(1, ...values);
  const slot = W / Math.max(days.length, 1);
  const bw = Math.max(2, Math.min(24, slot - 2));
  return (
    <svg viewBox={`0 0 ${W} ${H + 20}`} role="img" aria-label="Bar chart by day" className="w-full">
      <line x1={0} y1={H} x2={W} y2={H} className="stroke-gray-200" />
      {days.map((d, i) => {
        const h = values[i] > 0 ? Math.max(3, (values[i] / max) * (H - 10)) : 0;
        return (
          <rect key={d} x={i * slot + (slot - bw) / 2} y={H - h} width={bw} height={h} rx={2} className="fill-brand-500">
            <title>{label(d, values[i])}</title>
          </rect>
        );
      })}
      {days.length > 0 && (
        <>
          <text x={0} y={H + 14} fontSize="10" className="fill-gray-500">{days[0]}</text>
          <text x={W} y={H + 14} fontSize="10" textAnchor="end" className="fill-gray-500">{days[days.length - 1]}</text>
        </>
      )}
    </svg>
  );
}

function Stat({ label, value, note, href, warn }: { label: string; value: string; note?: string; href?: string; warn?: boolean }) {
  const body = (
    <div className={`rounded-xl border p-4 shadow-sm ${warn ? 'border-amber-300 bg-amber-50' : 'border-gray-200 bg-white'}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {note && <p className="mt-1 text-xs text-gray-500">{note}</p>}
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}
