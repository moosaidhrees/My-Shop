import type { MetadataRoute } from 'next';
import { createClient } from '@/lib/supabase/server';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '');
  const supabase = await createClient();
  const { data: products } = await supabase.from('products').select('slug, updated_at').eq('status', 'active').limit(5000);
  return [
    { url: `${site}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${site}/products`, changeFrequency: 'daily', priority: 0.9 },
    ...['about', 'delivery', 'contact', 'privacy', 'terms'].map((p) => ({ url: `${site}/${p}`, changeFrequency: 'monthly' as const, priority: 0.3 })),
    ...(products ?? []).map((p) => ({ url: `${site}/products/${p.slug}`, lastModified: p.updated_at, changeFrequency: 'weekly' as const, priority: 0.7 })),
  ];
}
