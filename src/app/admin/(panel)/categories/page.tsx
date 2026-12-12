import { requireStaff } from '@/lib/staff';
import { can } from '@/lib/rbac';
import { saveCategoryAction } from '@/actions/admin-products';
import { CategoryRow } from './CategoryRow';
import { getT, pick } from '@/i18n';

export default async function AdminCategoriesPage() {
  const { supabase, staff } = await requireStaff('products.view');
  const manage = can(staff.role, 'products.manage');
  const { lang } = await getT();
  const { data: categories } = await supabase.from('categories').select('*').order('sort_order').order('name_en');
  const topLevel = (categories ?? []).filter((c) => !c.parent_id).map((c) => ({ id: c.id, name_en: pick(c, 'name', lang) }));

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-2xl font-bold">Categories</h1>
      <p className="text-sm text-gray-600">Two levels deep. A category that has products cannot be deleted; deactivate it instead.</p>
      <div className="space-y-3">
        {(categories ?? []).map((c) => (
          <CategoryRow key={c.id} category={c} parents={topLevel.filter((p) => p.id !== c.id)} canManage={manage} action={saveCategoryAction.bind(null, c.id)} />
        ))}
      </div>
      {manage && (
        <details className="card p-4" open={(categories ?? []).length === 0}>
          <summary className="cursor-pointer font-medium text-brand-700">Add a category</summary>
          <div className="mt-3">
            <CategoryRow category={null} parents={topLevel} canManage action={saveCategoryAction.bind(null, null)} />
          </div>
        </details>
      )}
    </div>
  );
}
