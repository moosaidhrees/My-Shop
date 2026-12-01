import { z } from 'zod';

export function normalizePhone(raw: string): string {
  const s = raw.replace(/[\s-]/g, '');
  if (/^\d{7}$/.test(s)) return `+960${s}`; // Maldives local number
  if (s.startsWith('00')) return `+${s.slice(2)}`;
  if (/^960\d{7}$/.test(s)) return `+${s}`;
  return s.startsWith('+') ? s : `+${s}`;
}

export const phoneSchema = z
  .string()
  .trim()
  .refine((s) => /^\+?[\d\s-]{7,18}$/.test(s), 'invalid_phone')
  .transform(normalizePhone);

export const uuid = z.string().uuid();

export const checkoutSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: phoneSchema,
  email: z.string().trim().toLowerCase().email().max(200),
  zone_id: uuid,
  address: z.string().trim().min(3).max(300),
  notes: z.string().trim().max(500).optional().default(''),
  idempotency_key: uuid,
  turnstile: z.string().optional(),
  items: z
    .array(z.object({ variant_id: uuid, qty: z.coerce.number().int().min(1).max(99) }))
    .min(1)
    .max(30),
});

export const trackLookupSchema = z.object({
  order_no: z.string().trim().toUpperCase().regex(/^FH-\d{6}$/),
  contact: z.string().trim().min(5).max(200),
  turnstile: z.string().optional(),
});

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

export const productSchema = z.object({
  name_en: z.string().trim().min(2).max(200),
  name_dv: z.string().trim().max(200).default(''),
  desc_en: z.string().trim().max(5000).default(''),
  desc_dv: z.string().trim().max(5000).default(''),
  category_id: uuid.nullable(),
  status: z.enum(['draft', 'active', 'archived']),
  slug: z.string().trim().max(80).optional(),
});

export const variantSchema = z.object({
  sku: z.string().trim().min(1).max(64),
  options: z.record(z.string().max(60), z.string().max(60)).default({}),
  price_laari: z.number().int().min(0).max(1_000_000_000),
  compare_at_laari: z.number().int().min(0).max(1_000_000_000).nullable(),
  low_stock_threshold: z.number().int().min(0).max(100000),
  active: z.boolean(),
});

/** Parses "Size: M, Colour: Red" into {Size:"M", Colour:"Red"}. */
export function parseOptions(input: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of input.split(',')) {
    const i = part.indexOf(':');
    if (i < 1) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k && v) out[k] = v;
  }
  return out;
}

export const formatOptions = (o: Record<string, string>) =>
  Object.entries(o)
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');

/** Strips characters that are special inside PostgREST filter expressions (.or(...), ilike patterns). */
export const sanitizeSearch = (input: string) => input.replace(/[%,()*"'\\_]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
