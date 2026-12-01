import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Fixed-window rate limit stored in Postgres (no extra service needed).
 * Returns true when the request is allowed. Fails closed if the database is unreachable.
 */
export async function rateLimit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc('rate_limit_hit', {
    p_key: key,
    p_max: max,
    p_window: windowSeconds,
  });
  if (error) {
    console.error('rate_limit_hit failed', error.message);
    return false;
  }
  return data === true;
}
