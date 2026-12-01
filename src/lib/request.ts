import 'server-only';
import { headers } from 'next/headers';

export async function getIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get('x-forwarded-for');
  return (fwd ? fwd.split(',')[0].trim() : h.get('x-real-ip')) || 'unknown';
}
