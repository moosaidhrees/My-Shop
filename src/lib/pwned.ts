import 'server-only';
import { createHash } from 'node:crypto';

/**
 * Checks a password against the Have I Been Pwned range API using k-anonymity:
 * only the first 5 characters of the SHA-1 hash leave the server, never the password.
 * Fails open if the service is unreachable (so sign-up still works).
 */
export async function isPwnedPassword(password: string): Promise<boolean> {
  try {
    const hash = createHash('sha1').update(password).digest('hex').toUpperCase();
    const res = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { 'Add-Padding': 'true' },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return false;
    const text = await res.text();
    const suffix = hash.slice(5);
    return text.split('\n').some((line) => {
      const [s, count] = line.trim().split(':');
      return s === suffix && Number(count) > 0;
    });
  } catch {
    return false;
  }
}

export type PasswordProblem = 'short' | 'pwned' | null;

export async function checkPassword(password: string): Promise<PasswordProblem> {
  if (password.length < 12) return 'short';
  if (await isPwnedPassword(password)) return 'pwned';
  return null;
}
