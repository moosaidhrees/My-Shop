/** Money is stored as integer laari (1 MVR = 100 laari). */
export function formatMVR(laari: number): string {
  const v = (laari / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `MVR ${v}`;
}

/** Parses a user-entered MVR amount like "12.50" into laari. Returns null if invalid. */
export function mvrToLaari(input: string | number): number | null {
  if (typeof input === 'string' && input.trim() === '') return null; // empty is "missing", not zero
  const n = typeof input === 'number' ? input : Number(String(input).replace(/,/g, '').trim());
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) return null;
  return Math.round(n * 100);
}

export const laariToMvrInput = (laari: number | null | undefined): string =>
  laari == null ? '' : (laari / 100).toFixed(2);
