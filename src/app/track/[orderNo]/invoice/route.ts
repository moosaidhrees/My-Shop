import { NextResponse, type NextRequest } from 'next/server';
import { loadOrderForCustomer, loadOrderParts } from '@/lib/orders';
import { createAdminClient } from '@/lib/supabase/admin';
import { renderInvoiceHtml } from '@/lib/invoice';
import type { ShopSettings } from '@/lib/types';

export async function GET(request: NextRequest, { params }: { params: Promise<{ orderNo: string }> }) {
  const { orderNo } = await params;
  const token = request.nextUrl.searchParams.get('t');
  const order = await loadOrderForCustomer(orderNo, token);
  if (!order) return new NextResponse('Not found', { status: 404 });

  const [{ items }, { data: shop }] = await Promise.all([
    loadOrderParts(order.id),
    createAdminClient().from('shop_settings').select('*').eq('id', 1).single(),
  ]);

  const html = renderInvoiceHtml(order, items, shop as ShopSettings, 'invoice', request.headers.get('x-nonce') ?? '');
  return new NextResponse(html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' },
  });
}
