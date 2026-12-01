import 'server-only';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { safeEqual, sha256, verifyGrant } from '@/lib/security';
import type { Order, OrderHistory, OrderItem } from '@/lib/types';

/** One cookie per order, so granting access to a second order never revokes the first. */
export const trackCookieName = (orderNo: string) => `fh_t_${orderNo}`;

/**
 * Guest order access control. An order may be viewed or paid for only by:
 *  - the signed-in customer who owns it,
 *  - someone holding its secret tracking token (from the confirmation link), or
 *  - someone who passed the order-number + phone/email check recently (signed cookie).
 * Staff use the admin area, which is separately role-protected.
 */
export async function loadOrderForCustomer(orderNo: string, token?: string | null): Promise<Order | null> {
  const admin = createAdminClient();
  const { data: order } = await admin.from('orders').select('*').eq('order_no', orderNo).maybeSingle();
  if (!order) return null;

  if (token && safeEqual(sha256(token), order.tracking_token_hash)) return order as Order;

  const jar = await cookies();
  if (verifyGrant(jar.get(trackCookieName(orderNo))?.value, orderNo)) return order as Order;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user && order.customer_user_id === user.id) return order as Order;

  return null;
}

export async function loadOrderParts(orderId: string) {
  const admin = createAdminClient();
  const [items, history] = await Promise.all([
    admin.from('order_items').select('*').eq('order_id', orderId).order('name_en'),
    admin.from('order_status_history').select('*').eq('order_id', orderId).order('created_at'),
  ]);
  return {
    items: (items.data ?? []) as OrderItem[],
    history: (history.data ?? []) as OrderHistory[],
  };
}
