'use server';
import { randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { checkoutSchema } from '@/lib/validation';
import { rateLimit } from '@/lib/rate-limit';
import { verifyTurnstile } from '@/lib/turnstile';
import { getIp } from '@/lib/request';
import { sha256, signGrant } from '@/lib/security';
import { notifyCustomer, notifyOrderStaff, trackingLink } from '@/lib/notify';
import { getLang } from '@/i18n';
import { trackCookieName } from '@/lib/orders';

function safeJson(value: FormDataEntryValue | null): unknown {
  try {
    return JSON.parse(String(value ?? '[]'));
  } catch {
    return [];
  }
}

export interface CheckoutResult {
  ok: boolean;
  error?: 'rate' | 'captcha' | 'invalid' | 'stock' | 'open_orders' | 'generic';
  orderNo?: string;
  token?: string;
}

/**
 * Places an order. Every security-relevant decision is made here or in the
 * place_order() database function — never trusted from the client:
 *  - prices and stock come from the database, not from the submitted cart
 *  - the idempotency key stops a double-submit from creating two orders
 *  - rate limiting and (in production) a CAPTCHA slow down abuse
 */
export async function placeOrderAction(formData: FormData): Promise<CheckoutResult> {
  const ip = await getIp();
  if (!(await rateLimit(`checkout:${ip}`, 8, 300))) return { ok: false, error: 'rate' };

  const raw = {
    name: String(formData.get('name') ?? ''),
    phone: String(formData.get('phone') ?? ''),
    email: String(formData.get('email') ?? ''),
    zone_id: String(formData.get('zone_id') ?? ''),
    address: String(formData.get('address') ?? ''),
    notes: String(formData.get('notes') ?? ''),
    idempotency_key: String(formData.get('idempotency_key') ?? ''),
    turnstile: String(formData.get('cf-turnstile-response') ?? ''),
    items: safeJson(formData.get('items')),
  };

  const parsed = checkoutSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: 'invalid' };
  const input = parsed.data;

  if (!(await verifyTurnstile(input.turnstile, ip))) return { ok: false, error: 'captcha' };
  if (!(await rateLimit(`checkout:${input.email}`, 5, 600))) return { ok: false, error: 'rate' };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const admin = createAdminClient();
  const trackingToken = randomUUID();
  const lang = await getLang();

  const { data, error } = await admin.rpc('place_order', {
    p: {
      idempotency_key: input.idempotency_key,
      tracking_token_hash: sha256(trackingToken),
      user_id: user?.id ?? null,
      name: input.name,
      phone: input.phone,
      email: input.email,
      lang,
      zone_id: input.zone_id,
      address: input.address,
      notes: input.notes,
      items: input.items,
    },
  });

  if (error) {
    if (error.message.includes('insufficient_stock') || error.message.includes('unavailable_item')) return { ok: false, error: 'stock' };
    if (error.message.includes('too_many_open_orders')) return { ok: false, error: 'open_orders' };
    if (error.message.includes('invalid_zone')) return { ok: false, error: 'invalid' };
    console.error('place_order failed', error.message);
    return { ok: false, error: 'generic' };
  }

  const orderNo = data.order_no as string;
  const duplicate = data.duplicate === true;

  // Whoever placed (or safely retried) the order gets a signed access cookie for 14 days, so the
  // confirmation page works even when the retry has no valid tracking token.
  const TTL = 60 * 60 * 24 * 14;
  const jar = await cookies();
  jar.set(trackCookieName(orderNo), signGrant(orderNo, TTL), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: TTL,
  });

  if (!duplicate) {
    await Promise.allSettled([
      notifyCustomer({ order_no: orderNo, email: input.email, phone: input.phone, lang }, 'placed', {
        link: trackingLink(orderNo, trackingToken),
      }),
      notifyOrderStaff(orderNo, 'placed'),
    ]);
  }

  // On a duplicate the freshly generated token does not match the stored hash, so do not return it.
  return duplicate ? { ok: true, orderNo } : { ok: true, orderNo, token: trackingToken };
}
