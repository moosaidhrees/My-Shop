import { NextResponse, type NextRequest } from 'next/server';
import { authorizeStaff } from '@/lib/staff';
import { renderInvoiceHtml } from '@/lib/invoice';
import type { Order, OrderItem, ShopSettings } from '@/lib/types';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorizeStaff('orders.view');
  if (!auth.ok) return new NextResponse('Forbidden', { status: auth.reason === 'login' ? 401 : 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse('Not found', { status: 404 });

  const { supabase } = auth;
  const [{ data: order }, { data: items }, { data: shop }] = await Promise.all([
    supabase.from('orders').select('*').eq('id', id).maybeSingle(),
    supabase.from('order_items').select('*').eq('order_id', id).order('name_en'),
    supabase.from('shop_settings').select('*').eq('id', 1).single(),
  ]);
  if (!order) return new NextResponse('Not found', { status: 404 });

  const kind = request.nextUrl.searchParams.get('kind') === 'delivery' ? 'delivery' : 'invoice';
  const html = renderInvoiceHtml(order as Order, (items ?? []) as OrderItem[], shop as ShopSettings, kind, request.headers.get('x-nonce') ?? '');
  return new NextResponse(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
}
