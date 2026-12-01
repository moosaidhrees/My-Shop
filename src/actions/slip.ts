'use server';
import { randomUUID } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { loadOrderForCustomer } from '@/lib/orders';
import { rateLimit } from '@/lib/rate-limit';
import { getIp } from '@/lib/request';
import { sha256, sniffMime } from '@/lib/security';
import { notifyOrderStaff } from '@/lib/notify';

const MAX_BYTES = 5 * 1024 * 1024;
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };

export type SlipStart = { ok: true; path: string; token: string } | { ok: false; error: 'rate' | 'forbidden' | 'closed' | 'type' | 'size' | 'generic' };
export type SlipDone = { ok: true; duplicate: boolean } | { ok: false; error: 'rate' | 'forbidden' | 'invalid_file' | 'closed' | 'too_many' | 'generic' };

/**
 * Step 1: after checking the caller really owns/holds this order, hand out a short-lived signed
 * upload link into the PRIVATE slips bucket. The browser then uploads straight to storage
 * (Vercel functions cap request bodies at a few MB).
 */
export async function startSlipUploadAction(orderNo: string, token: string | null, mime: string, size: number): Promise<SlipStart> {
  if (!(await rateLimit(`slip:${await getIp()}`, 20, 600))) return { ok: false, error: 'rate' };
  const order = await loadOrderForCustomer(orderNo, token);
  if (!order) return { ok: false, error: 'forbidden' };
  if (order.status !== 'pending' && order.status !== 'slip_uploaded') return { ok: false, error: 'closed' };
  if (!EXT[mime]) return { ok: false, error: 'type' };
  if (!Number.isFinite(size) || size <= 0 || size > MAX_BYTES) return { ok: false, error: 'size' };

  const path = `${order.id}/${randomUUID()}.${EXT[mime]}`;
  const { data, error } = await createAdminClient().storage.from('slips').createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: 'generic' };
  return { ok: true, path, token: data.token };
}

/**
 * Step 2: after the browser uploaded, the SERVER downloads the object, verifies its real type
 * from the file content (never the name or declared type), hashes it for duplicate detection,
 * and only then records it and moves the order to "Slip Uploaded".
 */
export async function finalizeSlipAction(orderNo: string, token: string | null, path: string): Promise<SlipDone> {
  if (!(await rateLimit(`slip-final:${await getIp()}`, 20, 600))) return { ok: false, error: 'rate' };
  const order = await loadOrderForCustomer(orderNo, token);
  if (!order) return { ok: false, error: 'forbidden' };
  if (!path.startsWith(`${order.id}/`) || path.includes('..')) return { ok: false, error: 'forbidden' };
  if (order.status !== 'pending' && order.status !== 'slip_uploaded') return { ok: false, error: 'closed' };

  const admin = createAdminClient();

  // A path that is already recorded belongs to an existing slip. Refuse it, and never touch the
  // stored file: the cleanup below must only ever remove files that were never recorded.
  const { data: recorded } = await admin.from('order_slips').select('id').eq('path', path).maybeSingle();
  if (recorded) return { ok: false, error: 'forbidden' };

  const { data: blob, error: dlErr } = await admin.storage.from('slips').download(path);
  if (dlErr || !blob) return { ok: false, error: 'generic' };

  const buf = Buffer.from(await blob.arrayBuffer());
  const mime = sniffMime(buf);
  if (!mime || buf.length > MAX_BYTES) {
    await admin.storage.from('slips').remove([path]);
    return { ok: false, error: 'invalid_file' };
  }

  const { data, error } = await admin.rpc('customer_attach_slip', {
    p_order: order.id,
    p_path: path,
    p_sha: sha256(buf),
    p_size: buf.length,
    p_mime: mime,
  });
  if (error) {
    // Only delete a file that no slip row points to (a concurrent request may have just recorded it).
    const { data: nowRecorded } = await admin.from('order_slips').select('id').eq('path', path).maybeSingle();
    if (!nowRecorded) await admin.storage.from('slips').remove([path]);
    if (error.message.includes('order_closed')) return { ok: false, error: 'closed' };
    if (error.message.includes('too_many_slips')) return { ok: false, error: 'too_many' };
    console.error('customer_attach_slip failed', error.message);
    return { ok: false, error: 'generic' };
  }

  await notifyOrderStaff(order.order_no, 'slip_uploaded');
  return { ok: true, duplicate: data?.duplicate === true };
}
