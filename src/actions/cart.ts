'use server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { rateLimit } from '@/lib/rate-limit';
import { getIp } from '@/lib/request';
import { publicUrl } from '@/lib/types';

export interface PricedLine {
  variantId: string;
  nameEn: string;
  nameDv: string;
  options: Record<string, string>;
  priceLaari: number;
  available: number;
  qty: number; // clamped to what is available
  image: string | null;
  problem: 'unavailable' | 'reduced' | null;
}

const itemsSchema = z.array(z.object({ variantId: z.string().uuid(), qty: z.number().int().min(1).max(99) })).max(30);

/** Re-prices the cart from the database. The browser's stored prices are never used for an order. */
export async function priceCartAction(input: unknown): Promise<PricedLine[]> {
  const parsed = itemsSchema.safeParse(input);
  if (!parsed.success || parsed.data.length === 0) return [];
  if (!(await rateLimit(`price:${await getIp()}`, 120, 60))) return [];

  const supabase = await createClient(); // RLS: only active products and variants are visible
  const ids = parsed.data.map((i) => i.variantId);
  const { data: variants } = await supabase
    .from('variants')
    .select('id, options, price_laari, stock, reserved, product_id, products(name_en, name_dv)')
    .in('id', ids)
    .eq('active', true);

  const { data: images } = await supabase
    .from('product_images')
    .select('product_id, path_400, position')
    .in('product_id', [...new Set((variants ?? []).map((v) => v.product_id))])
    .order('position');

  const out: PricedLine[] = [];
  for (const item of parsed.data) {
    const v = (variants ?? []).find((x) => x.id === item.variantId);
    if (!v) {
      out.push({ variantId: item.variantId, nameEn: '', nameDv: '', options: {}, priceLaari: 0, available: 0, qty: 0, image: null, problem: 'unavailable' });
      continue;
    }
    const product = Array.isArray(v.products) ? v.products[0] : v.products;
    const available = Math.max(0, v.stock - v.reserved);
    const qty = Math.min(item.qty, available);
    out.push({
      variantId: v.id,
      nameEn: product?.name_en ?? '',
      nameDv: product?.name_dv ?? '',
      options: v.options as Record<string, string>,
      priceLaari: v.price_laari,
      available,
      qty,
      image: publicUrl((images ?? []).find((i) => i.product_id === v.product_id)?.path_400),
      problem: available === 0 ? 'unavailable' : qty < item.qty ? 'reduced' : null,
    });
  }
  return out;
}
