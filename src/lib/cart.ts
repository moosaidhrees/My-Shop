'use client';

/**
 * Cart lives in localStorage for a per-browser convenience (survives a refresh).
 * It is NEVER trusted for price or stock: checkout always re-fetches and
 * re-validates every line against the database before an order is created.
 */
export interface CartLine {
  variantId: string;
  productSlug: string;
  nameEn: string;
  nameDv: string;
  options: Record<string, string>;
  priceLaari: number;
  image: string | null;
  qty: number;
}

const KEY = 'fihaara_cart_v1';

function read(): CartLine[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as CartLine[]) : [];
  } catch {
    return [];
  }
}

function write(lines: CartLine[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lines));
    window.dispatchEvent(new CustomEvent('fihaara:cart'));
  } catch {
    // localStorage unavailable (private mode, quota) — cart just won't persist this session.
  }
}

export function getCart(): CartLine[] {
  return read();
}

export function addToCart(line: CartLine) {
  const lines = read();
  const existing = lines.find((l) => l.variantId === line.variantId);
  if (existing) existing.qty = Math.min(99, existing.qty + line.qty);
  else lines.push(line);
  write(lines);
}

export function setQty(variantId: string, qty: number) {
  const lines = read()
    .map((l) => (l.variantId === variantId ? { ...l, qty: Math.max(0, Math.min(99, qty)) } : l))
    .filter((l) => l.qty > 0);
  write(lines);
}

export function removeFromCart(variantId: string) {
  write(read().filter((l) => l.variantId !== variantId));
}

export function clearCart() {
  write([]);
}

export const cartTotal = (lines: CartLine[]) => lines.reduce((sum, l) => sum + l.priceLaari * l.qty, 0);
export const cartCount = (lines: CartLine[]) => lines.reduce((sum, l) => sum + l.qty, 0);
