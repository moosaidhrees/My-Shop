import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getT, pick } from '@/i18n';
import { createClient } from '@/lib/supabase/server';
import { type Product, type ProductImage, type Variant } from '@/lib/types';
import { ProductView } from './BuyBox';

export const revalidate = 30;

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { t, lang } = await getT();
  const supabase = await createClient();

  const { data: product } = await supabase.from('products').select('*').eq('slug', slug).eq('status', 'active').maybeSingle();
  if (!product) notFound();

  const [{ data: variants }, { data: images }] = await Promise.all([
    supabase.from('variants').select('*').eq('product_id', product.id).eq('active', true).order('position'),
    supabase.from('product_images').select('*').eq('product_id', product.id).order('position'),
  ]);

  const p = product as Product;
  const allImages = (images ?? []) as ProductImage[];

  return (
    <div>
      <nav className="mb-4 text-sm text-gray-500">
        <Link href="/products" className="hover:underline">
          {t('nav_products')}
        </Link>
        <span className="mx-2">›</span>
        <span className="text-gray-700">{pick(p, 'name', lang)}</span>
      </nav>
      <ProductView
        productSlug={p.slug}
        nameEn={p.name_en}
        nameDv={p.name_dv}
        title={pick(p, 'name', lang)}
        description={pick(p, 'desc', lang)}
        lang={lang}
        variants={(variants ?? []) as Variant[]}
        images={allImages}
        t={{
          choose_option: t('choose_option'),
          qty: t('qty'),
          add_to_cart: t('add_to_cart'),
          added: t('added'),
          in_stock: t('in_stock'),
          out_of_stock: t('out_of_stock'),
          buy_now: t('buy_now'),
          about_item: t('about_item'),
          delivery_note: t('delivery_note'),
          mrp: t('mrp'),
        }}
      />
    </div>
  );
}
