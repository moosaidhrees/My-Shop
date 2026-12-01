import 'server-only';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const sha256 = (input: string | Buffer) => createHash('sha256').update(input).digest('hex');
export const randomToken = (bytes = 24) => randomBytes(bytes).toString('base64url');

export function safeEqual(a: string, b: string): boolean {
  const A = Buffer.from(a);
  const B = Buffer.from(b);
  return A.length === B.length && timingSafeEqual(A, B);
}

function secret(): string {
  const s = process.env.TRACKING_SECRET;
  if (!s || s.length < 32) throw new Error('TRACKING_SECRET must be set to 32+ random characters');
  return s;
}

const mac = (payload: string) => createHmac('sha256', secret()).update(payload).digest('base64url');

/** Short-lived signed grant proving a guest passed the order-number + contact check. */
export function signGrant(orderNo: string, ttlSeconds = 7200): string {
  const payload = `${orderNo}.${Math.floor(Date.now() / 1000) + ttlSeconds}`;
  return `${payload}.${mac(payload)}`;
}

export function verifyGrant(value: string | undefined, orderNo: string): boolean {
  if (!value) return false;
  const i = value.lastIndexOf('.');
  if (i < 0) return false;
  const payload = value.slice(0, i);
  if (!safeEqual(value.slice(i + 1), mac(payload))) return false;
  const [no, exp] = payload.split('.');
  return no === orderNo && Number(exp) > Date.now() / 1000;
}

/** Detects real file type from content, never from the file name or declared type. */
export function sniffMime(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
  return null;
}
