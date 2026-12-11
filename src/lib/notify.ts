import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

type Lang = 'en' | 'dv';
export type OrderEvent = 'placed' | 'slip_uploaded' | 'approved' | 'rejected' | 'delivered' | 'slip_requested';

const subjects: Record<OrderEvent, Record<Lang, string>> = {
  placed: { en: 'We received your order', dv: 'ތިޔަބޭފުޅާގެ އޯޑަރު ލިބިއްޖެ' },
  slip_uploaded: { en: 'Bank slip received', dv: 'ބޭންކް ސްލިޕް ލިބިއްޖެ' },
  approved: { en: 'Your order is approved', dv: 'ތިޔަބޭފުޅާގެ އޯޑަރު ފާސްކުރެވިއްޖެ' },
  rejected: { en: 'Your order was rejected', dv: 'ތިޔަބޭފުޅާގެ އޯޑަރު ބާތިލުކުރެވިއްޖެ' },
  delivered: { en: 'Your order was delivered', dv: 'ތިޔަބޭފުޅާގެ އޯޑަރު ހަވާލުކުރެވިއްޖެ' },
  slip_requested: { en: 'Please upload a new bank slip', dv: 'އައު ބޭންކް ސްލިޕެއް އަޕްލޯޑް ކުރައްވާ' },
};

const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '');

async function sendEmail(to: string, subject: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to, subject, text }),
  });
  if (!res.ok) console.error('email failed', res.status);
}

/**
 * Viber: this posts to a generic HTTP endpoint (VIBER_API_URL) with a bearer token.
 * Adapt the body to whichever Viber business messaging provider you sign up with.
 */
async function sendViber(phone: string, text: string) {
  const url = process.env.VIBER_API_URL;
  const token = process.env.VIBER_AUTH_TOKEN;
  if (!url || !token) return;
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ receiver: phone, sender: process.env.VIBER_SENDER || 'Stallion Fresh', text }),
  });
  if (!res.ok) console.error('viber failed', res.status);
}

export interface NotifyOrder {
  order_no: string;
  email: string;
  phone: string;
  lang: string;
}

/** Never throws: a notification outage must not break checkout or an admin action. */
export async function notifyCustomer(order: NotifyOrder, event: OrderEvent, extra?: { link?: string; note?: string }) {
  try {
    const lang: Lang = order.lang === 'dv' ? 'dv' : 'en';
    const subject = `${subjects[event][lang]} (${order.order_no})`;
    const lines = [subject];
    if (extra?.note) lines.push(extra.note);
    if (extra?.link) lines.push(extra.link);
    const text = lines.join('\n\n');
    await Promise.allSettled([sendEmail(order.email, subject, text), sendViber(order.phone, text)]);
  } catch (e) {
    console.error('notifyCustomer failed', e);
  }
}

/** Tells active Super Admins and Order Managers about something needing review. */
export async function notifyOrderStaff(orderNo: string, event: 'placed' | 'slip_uploaded') {
  try {
    const { data } = await createAdminClient()
      .from('staff_profiles')
      .select('email')
      .in('role', ['super_admin', 'order_manager'])
      .eq('active', true);
    const subject = event === 'placed' ? `New order ${orderNo}` : `Slip uploaded for ${orderNo}`;
    const text = `${subject}\n\n${siteUrl()}/admin/orders`;
    await Promise.allSettled((data ?? []).map((s) => sendEmail(s.email, subject, text)));
  } catch (e) {
    console.error('notifyOrderStaff failed', e);
  }
}

export const trackingLink = (orderNo: string, token: string) =>
  `${siteUrl()}/track/${encodeURIComponent(orderNo)}?t=${encodeURIComponent(token)}`;

/** Link to the tracking lookup page (customer enters phone/email), used when we have no secret token. */
export const trackPageLink = (orderNo: string) => `${siteUrl()}/track?no=${encodeURIComponent(orderNo)}`;
