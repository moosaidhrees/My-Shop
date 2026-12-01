import { describe, expect, it } from 'vitest';
import { formatMVR, mvrToLaari, laariToMvrInput } from '@/lib/money';
import { normalizePhone, checkoutSchema, parseOptions, formatOptions, sanitizeSearch, slugify } from '@/lib/validation';

describe('money', () => {
  it('formats laari as MVR', () => {
    expect(formatMVR(0)).toBe('MVR 0.00');
    expect(formatMVR(12345)).toBe('MVR 123.45');
    expect(formatMVR(100000)).toBe('MVR 1,000.00');
  });

  it('parses user input to integer laari without float drift', () => {
    expect(mvrToLaari('12.50')).toBe(1250);
    expect(mvrToLaari('0.1')).toBe(10);
    expect(mvrToLaari('1,234.56')).toBe(123456);
    expect(mvrToLaari('19.99')).toBe(1999);
  });

  it('rejects invalid amounts', () => {
    expect(mvrToLaari('abc')).toBeNull();
    expect(mvrToLaari('-1')).toBeNull();
    expect(mvrToLaari('')).toBeNull();
    expect(mvrToLaari('0')).toBe(0);
  });

  it('round-trips for form fields', () => {
    expect(laariToMvrInput(1250)).toBe('12.50');
    expect(laariToMvrInput(null)).toBe('');
  });
});

describe('phone normalization', () => {
  it('adds the Maldives country code to 7-digit numbers', () => {
    expect(normalizePhone('7771234')).toBe('+9607771234');
    expect(normalizePhone('777-1234')).toBe('+9607771234');
  });
  it('handles international prefixes', () => {
    expect(normalizePhone('009607771234')).toBe('+9607771234');
    expect(normalizePhone('+9607771234')).toBe('+9607771234');
    expect(normalizePhone('9607771234')).toBe('+9607771234');
  });
});

describe('checkout schema', () => {
  const base = {
    name: 'Aisha Ali',
    phone: '7771234',
    email: 'Aisha@Example.com',
    zone_id: '11111111-1111-4111-8111-111111111111',
    address: 'H. Example, Hanimaadhoo',
    idempotency_key: '22222222-2222-4222-8222-222222222222',
    items: [{ variant_id: '33333333-3333-4333-8333-333333333333', qty: 2 }],
  };

  it('accepts a valid order and normalizes phone and email', () => {
    const r = checkoutSchema.safeParse(base);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.email).toBe('aisha@example.com');
      expect(r.data.phone).toBe('+9607771234');
    }
  });

  it('rejects empty carts, bad quantities and bad ids', () => {
    expect(checkoutSchema.safeParse({ ...base, items: [] }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, items: [{ variant_id: base.items[0].variant_id, qty: 0 }] }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, items: [{ variant_id: base.items[0].variant_id, qty: 500 }] }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, zone_id: 'not-a-uuid' }).success).toBe(false);
  });
});

describe('helpers', () => {
  it('parses and formats variant options', () => {
    expect(parseOptions('Size: M, Colour: Red')).toEqual({ Size: 'M', Colour: 'Red' });
    expect(parseOptions('')).toEqual({});
    expect(formatOptions({ Size: 'M' })).toBe('Size: M');
  });

  it('removes characters that are special in PostgREST filters', () => {
    expect(sanitizeSearch('a,b)(c%d_e*"f')).not.toMatch(/[,()%_*"]/);
  });

  it('makes URL slugs', () => {
    expect(slugify('Basmati Rice 5 kg!')).toBe('basmati-rice-5-kg');
  });
});
