'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { trackLookupSchema, normalizePhone } from '@/lib/validation';
import { rateLimit } from '@/lib/rate-limit';
import { verifyTurnstile } from '@/lib/turnstile';
import { getIp } from '@/lib/request';
import { signGrant } from '@/lib/security';
import { trackCookieName } from '@/lib/orders';

export interface LookupState {
  error?: 'rate' | 'captcha' | 'not_found' | 'invalid';
}

/**
 * Guest order lookup: order number + the phone or email used on the order.
 * Failures are deliberately identical ("not found") so order numbers cannot be probed,
 * and attempts are rate limited per IP and per order number.
 */
export async function lookupOrderAction(_prev: LookupState, formData: FormData): Promise<LookupState> {
  const ip = await getIp();
  if (!(await rateLimit(`track:${ip}`, 10, 600))) return { error: 'rate' };

  const parsed = trackLookupSchema.safeParse({
    order_no: String(formData.get('order_no') ?? ''),
    contact: String(formData.get('contact') ?? ''),
    turnstile: String(formData.get('cf-turnstile-response') ?? ''),
  });
  if (!parsed.success) return { error: 'invalid' };
  const { order_no, contact, turnstile } = parsed.data;

  if (!(await rateLimit(`track-order:${order_no}`, 10, 3600))) return { error: 'rate' };
  if (!(await verifyTurnstile(turnstile, ip))) return { error: 'captcha' };

  const { data: order } = await createAdminClient().from('orders').select('order_no, phone, email').eq('order_no', order_no).maybeSingle();

  const asPhone = normalizePhone(contact);
  const match = order && (order.email.toLowerCase() === contact.toLowerCase() || order.phone === asPhone);
  if (!match) return { error: 'not_found' };

  (await cookies()).set(trackCookieName(order.order_no), signGrant(order.order_no, 7200), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 7200,
  });
  redirect(`/track/${order.order_no}`);
}
