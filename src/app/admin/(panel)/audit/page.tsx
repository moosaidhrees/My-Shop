import Link from 'next/link';
import { requireStaff } from '@/lib/staff';
import { sanitizeSearch } from '@/lib/validation';

const PAGE = 50;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireStaff('audit.view');
  const page = Math.max(1, Number(sp.page) || 1);

  let query = supabase
    .from('audit_log')
    .select('id, created_at, actor_email, action, entity, entity_id, details, ip', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (sp.q) {
    const term = sanitizeSearch(sp.q);
    if (term) query = query.or(`actor_email.ilike.%${term}%,action.ilike.%${term}%,entity_id.ilike.%${term}%`);
  }
  const { data: rows, count } = await query;
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE));

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Audit log</h1>
      <p className="text-sm text-gray-600">Append-only record of staff actions. It cannot be edited or deleted from the app.</p>
      <form className="card flex gap-3 p-4" method="get">
        <input name="q" defaultValue={sp.q} placeholder="Search by person, action or reference" className="input max-w-sm" />
        <button className="btn-primary">Search</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-500"><tr><th className="p-3">When</th><th>Who</th><th>Action</th><th>Reference</th><th>Details</th><th>IP</th></tr></thead>
          <tbody>
            {(rows ?? []).map((r) => (
              <tr key={r.id} className="border-t align-top">
                <td className="p-3 whitespace-nowrap">{new Date(r.created_at).toLocaleString('en-GB', { timeZone: 'Indian/Maldives' })}</td>
                <td>{r.actor_email}</td>
                <td className="font-mono text-xs">{r.action}</td>
                <td className="text-xs">{r.entity} {r.entity_id}</td>
                <td className="max-w-xs break-words text-xs text-gray-600">{Object.keys(r.details ?? {}).length ? JSON.stringify(r.details) : ''}</td>
                <td className="text-xs">{r.ip}</td>
              </tr>
            ))}
            {(!rows || rows.length === 0) && <tr><td colSpan={6} className="p-6 text-center text-gray-500">Nothing logged yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
          {page > 1 && <Link className="btn-secondary" href={`/admin/audit?q=${sp.q ?? ''}&page=${page - 1}`}>Previous</Link>}
          <span>{page} / {totalPages}</span>
          {page < totalPages && <Link className="btn-secondary" href={`/admin/audit?q=${sp.q ?? ''}&page=${page + 1}`}>Next</Link>}
        </nav>
      )}
    </div>
  );
}
