import { notFound } from 'next/navigation';
import Image from 'next/image';
import { getT, pick } from '@/i18n';
import { createClient } from '@/lib/supabase/server';
import { publicUrl, type Product, type ProductImage, type Variant } from '@/lib/types';
import { ProductBuyBox } from './BuyBox';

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
  const cover = allImages[0];

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div>
        <div className="relative aspect-square overflow-hidden rounded-xl bg-gray-100">
          {cover && (
            <Image
              src={publicUrl(cover.path_1600) ?? ''}
              alt={lang === 'dv' ? cover.alt_dv || cover.alt_en : cover.alt_en}
              fill
              priority
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-cover"
            />
          )}
        </div>
        {allImages.length > 1 && (
          <div className="mt-3 grid grid-cols-5 gap-2">
            {allImages.slice(0, 8).map((img) => (
              <div key={img.id} className="relative aspect-square overflow-hidden rounded-lg bg-gray-100">
                <Image src={publicUrl(img.path_400) ?? ''} alt={lang === 'dv' ? img.alt_dv || img.alt_en : img.alt_en} fill sizes="20vw" className="object-cover" />
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h1 className="text-2xl font-bold">{pick(p, 'name', lang)}</h1>
        <p className="mt-3 whitespace-pre-line text-gray-700">{pick(p, 'desc', lang)}</p>
        <ProductBuyBox productSlug={p.slug} nameEn={p.name_en} nameDv={p.name_dv} variants={(variants ?? []) as Variant[]} images={allImages} t={{
          choose_option: t('choose_option'),
          qty: t('qty'),
          add_to_cart: t('add_to_cart'),
          added: t('added'),
          in_stock: t('in_stock'),
          out_of_stock: t('out_of_stock'),
          cart_title: t('cart_title'),
        }} />
      </div>
    </div>
  );
}
