import { NextResponse, type NextRequest } from 'next/server';
import { authorizeStaff, audit } from '@/lib/staff';
import { ORDER_STATUSES } from '@/lib/types';

/** Neutralizes spreadsheet formula injection (cells starting with = + - @) and quotes the value. */
function csvCell(v: unknown): string {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(request: NextRequest) {
  const auth = await authorizeStaff('orders.export');
  if (!auth.ok) return new NextResponse('Forbidden', { status: auth.reason === 'login' ? 401 : 403 });
  const { supabase } = auth;

  const sp = request.nextUrl.searchParams;
  let query = supabase
    .from('orders')
    .select('order_no, status, created_at, customer_name, phone, email, atoll, island, address, subtotal_laari, delivery_fee_laari, gst_laari, total_laari')
    .order('created_at', { ascending: false })
    .limit(5000);

  const status = sp.get('status');
  if (status && (ORDER_STATUSES as string[]).includes(status)) query = query.eq('status', status);
  const from = sp.get('from');
  const to = sp.get('to');
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) query = query.gte('created_at', `${from}T00:00:00+05:00`);
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) query = query.lt('created_at', new Date(new Date(`${to}T00:00:00+05:00`).getTime() + 86_400_000).toISOString());

  const { data, error } = await query;
  if (error) return new NextResponse('Export failed', { status: 500 });

  const header = ['Order', 'Status', 'Created', 'Customer', 'Phone', 'Email', 'Atoll', 'Island', 'Address', 'Subtotal MVR', 'Delivery MVR', 'GST MVR', 'Total MVR'];
  const mvr = (n: number) => (n / 100).toFixed(2);
  const lines = [header.map(csvCell).join(',')];
  for (const o of data ?? []) {
    lines.push(
      [o.order_no, o.status, o.created_at, o.customer_name, o.phone, o.email, o.atoll, o.island, o.address, mvr(o.subtotal_laari), mvr(o.delivery_fee_laari), mvr(o.gst_laari), mvr(o.total_laari)]
        .map(csvCell)
        .join(','),
    );
  }

  await audit(supabase, 'orders.export', 'orders', '', { rows: data?.length ?? 0, status, from, to });

  return new NextResponse('﻿' + lines.join('\r\n'), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="stallion-fresh-orders-${new Date().toLocaleDateString('en-CA', { timeZone: 'Indian/Maldives' })}.csv"`,
      'cache-control': 'no-store',
    },
  });
}
