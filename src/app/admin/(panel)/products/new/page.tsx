import Link from 'next/link';
import { requireStaff } from '@/lib/staff';
import { createProductAction } from '@/actions/admin-products';
import { ProductForm } from '../ProductForm';
import { getT, pick } from '@/i18n';

export default async function NewProductPage() {
  const { supabase } = await requireStaff('products.manage');
  const { lang } = await getT();
  const { data: categories } = await supabase.from('categories').select('id, name_en, name_dv, parent_id').order('sort_order');
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/admin/products" className="text-sm text-brand-700 hover:underline">← Products</Link>
      <h1 className="text-2xl font-bold">New product</h1>
      <p className="text-sm text-gray-600">Create the product first, then add variants (price and stock) and images on the next screen.</p>
      <ProductForm action={createProductAction} categories={(categories ?? []).map((c) => ({ ...c, name_en: pick(c, 'name', lang) }))} submitLabel="Create product" />
    </div>
  );
}
