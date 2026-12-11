'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireStaffAction, audit } from '@/lib/staff';
import { createAdminClient } from '@/lib/supabase/admin';
import { productSchema, variantSchema, slugify, uuid, parseOptions } from '@/lib/validation';
import { mvrToLaari } from '@/lib/money';
import { sniffMime } from '@/lib/security';
import type { ActionResult } from './admin-orders';

const refresh = (id?: string) => {
  revalidatePath('/admin/products');
  if (id) revalidatePath(`/admin/products/${id}`);
  revalidatePath('/products');
  revalidatePath('/');
};

function readProduct(fd: FormData) {
  return productSchema.safeParse({
    name_en: fd.get('name_en'),
    name_dv: fd.get('name_dv') ?? '',
    desc_en: fd.get('desc_en') ?? '',
    desc_dv: fd.get('desc_dv') ?? '',
    category_id: fd.get('category_id') ? String(fd.get('category_id')) : null,
    status: fd.get('status'),
    slug: String(fd.get('slug') ?? ''),
  });
}

async function uniqueSlug(supabase: Awaited<ReturnType<typeof requireStaffAction>>['supabase'], base: string, ignoreId?: string) {
  const root = slugify(base) || 'product';
  for (let i = 0; i < 20; i++) {
    const candidate = i === 0 ? root : `${root}-${i + 1}`;
    const { data } = await supabase.from('products').select('id').eq('slug', candidate).maybeSingle();
    if (!data || data.id === ignoreId) return candidate;
  }
  return `${root}-${Date.now()}`;
}

/** Publishing needs alt text (both languages) on every image and at least one active variant. */
async function publishProblem(supabase: Awaited<ReturnType<typeof requireStaffAction>>['supabase'], productId: string): Promise<string | null> {
  const [{ data: images }, { count }] = await Promise.all([
    supabase.from('product_images').select('alt_en, alt_dv').eq('product_id', productId),
    supabase.from('variants').select('id', { count: 'exact', head: true }).eq('product_id', productId).eq('active', true),
  ]);
  if (!count) return 'Add at least one active variant before publishing.';
  if ((images ?? []).some((i) => !i.alt_en.trim() || !i.alt_dv.trim())) return 'Every image needs alt text in English and Dhivehi before publishing.';
  return null;
}

export async function createProductAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireStaffAction('products.manage');
  const parsed = readProduct(fd);
  if (!parsed.success) return { ok: false, error: 'Please check the product name and fields.' };
  if (parsed.data.status === 'active') parsed.data.status = 'draft'; // a new product has no variants yet

  const slug = await uniqueSlug(supabase, parsed.data.slug || parsed.data.name_en);
  const { data, error } = await supabase.from('products').insert({ ...parsed.data, slug }).select('id').single();
  if (error || !data) return { ok: false, error: 'Could not create the product.' };
  await audit(supabase, 'product.create', 'product', data.id, { name: parsed.data.name_en });
  refresh();
  redirect(`/admin/products/${data.id}`);
}

export async function updateProductAction(productId: string, _prev: ActionResult, fd: FormData): Promise<ActionResult> {
  if (!uuid.safeParse(productId).success) return { ok: false, error: 'Invalid product.' };
  const { supabase } = await requireStaffAction('products.manage');
  const parsed = readProduct(fd);
  if (!parsed.success) return { ok: false, error: 'Please check the product name and fields.' };

  if (parsed.data.status === 'active') {
    const problem = await publishProblem(supabase, productId);
    if (problem) return { ok: false, error: problem };
  }
  const slug = await uniqueSlug(supabase, parsed.data.slug || parsed.data.name_en, productId);
  const { error } = await supabase.from('products').update({ ...parsed.data, slug }).eq('id', productId);
  if (error) return { ok: false, error: 'Could not save the product.' };
  await audit(supabase, 'product.update', 'product', productId, { status: parsed.data.status });
  refresh(productId);
  return { ok: true };
}

export async function duplicateProductAction(productId: string): Promise<void> {
  if (!uuid.safeParse(productId).success) return;
  const { supabase } = await requireStaffAction('products.manage');
  const { data: src } = await supabase.from('products').select('*').eq('id', productId).single();
  if (!src) return;
  const slug = await uniqueSlug(supabase, `${src.name_en} copy`);
  const { data: copy } = await supabase
    .from('products')
    .insert({ category_id: src.category_id, slug, name_en: `${src.name_en} (copy)`, name_dv: src.name_dv, desc_en: src.desc_en, desc_dv: src.desc_dv, status: 'draft' })
    .select('id')
    .single();
  if (!copy) return;
  const { data: vars } = await supabase.from('variants').select('*').eq('product_id', productId);
  if (vars?.length) {
    await supabase.from('variants').insert(
      vars.map((v) => ({ product_id: copy.id, sku: `${v.sku}-COPY-${Math.random().toString(36).slice(2, 6).toUpperCase()}`, options: v.options, price_laari: v.price_laari, compare_at_laari: v.compare_at_laari, stock: 0, low_stock_threshold: v.low_stock_threshold, active: v.active, position: v.position })),
    );
  }
  await audit(supabase, 'product.duplicate', 'product', copy.id, { from: productId });
  refresh();
  redirect(`/admin/products/${copy.id}`);
}

const archiveSchema = z.object({ productId: uuid, archived: z.boolean() });
export async function setProductArchivedAction(input: unknown): Promise<ActionResult> {
  const parsed = archiveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  const { supabase } = await requireStaffAction('products.manage');
  const { error } = await supabase.from('products').update({ status: parsed.data.archived ? 'archived' : 'draft' }).eq('id', parsed.data.productId);
  if (error) return { ok: false, error: 'Could not update.' };
  await audit(supabase, parsed.data.archived ? 'product.archive' : 'product.restore', 'product', parsed.data.productId);
  refresh(parsed.data.productId);
  return { ok: true };
}

// ---------- variants ----------
function readVariant(fd: FormData) {
  const price = mvrToLaari(String(fd.get('price') ?? ''));
  const compareRaw = String(fd.get('compare_at') ?? '').trim();
  const compare = compareRaw === '' ? null : mvrToLaari(compareRaw);
  if (price === null || (compareRaw !== '' && compare === null)) return null;
  const parsed = variantSchema.safeParse({
    sku: String(fd.get('sku') ?? ''),
    options: parseOptions(String(fd.get('options') ?? '')),
    price_laari: price,
    compare_at_laari: compare,
    low_stock_threshold: Number(fd.get('low_stock_threshold') ?? 5),
    active: fd.get('active') === 'on',
  });
  return parsed.success ? parsed.data : null;
}

export async function saveVariantAction(productId: string, variantId: string | null, _prev: ActionResult, fd: FormData): Promise<ActionResult> {
  if (!uuid.safeParse(productId).success || (variantId && !uuid.safeParse(variantId).success)) return { ok: false, error: 'Invalid request.' };
  const { supabase } = await requireStaffAction('products.manage');
  const v = readVariant(fd);
  if (!v) return { ok: false, error: 'Check the SKU, price and options (format "Size: M, Colour: Red").' };
  if (Object.keys(v.options).length > 3) return { ok: false, error: 'At most 3 options per variant.' };

  if (variantId) {
    const { error } = await supabase.from('variants').update(v).eq('id', variantId).eq('product_id', productId);
    if (error) return { ok: false, error: error.code === '23505' ? 'That SKU is already used.' : 'Could not save the variant.' };
    await audit(supabase, 'variant.update', 'variant', variantId, { price_laari: v.price_laari });
  } else {
    const initial = Math.max(0, Math.floor(Number(fd.get('initial_stock') ?? 0)) || 0);
    // Create with zero stock, then add the opening stock through admin_adjust_stock so the
    // stock movement and audit row are written by the database function (stock_movements has no
    // direct insert policy).
    const { data, error } = await supabase.from('variants').insert({ ...v, product_id: productId, stock: 0 }).select('id').single();
    if (error || !data) return { ok: false, error: error?.code === '23505' ? 'That SKU is already used.' : 'Could not add the variant.' };
    if (initial > 0) {
      const { error: stockErr } = await supabase.rpc('admin_adjust_stock', { p_variant: data.id, p_delta: initial, p_reason: 'initial stock' });
      if (stockErr) return { ok: false, error: 'Variant added, but the opening stock could not be set. Adjust it from the variant row.' };
    }
    await audit(supabase, 'variant.create', 'variant', data.id, { sku: v.sku });
  }
  refresh(productId);
  return { ok: true };
}

const stockSchema = z.object({ variantId: uuid, productId: uuid, delta: z.number().int().min(-100000).max(100000).refine((n) => n !== 0), reason: z.string().trim().min(2).max(200) });
export async function adjustStockAction(input: unknown): Promise<ActionResult> {
  const parsed = stockSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Enter a non-zero amount and a reason.' };
  const { supabase } = await requireStaffAction('products.manage');
  const { error } = await supabase.rpc('admin_adjust_stock', { p_variant: parsed.data.variantId, p_delta: parsed.data.delta, p_reason: parsed.data.reason });
  if (error) {
    if (error.message.includes('variants_stock_valid')) return { ok: false, error: 'Stock cannot go below the amount reserved by open orders.' };
    return { ok: false, error: 'Could not adjust stock.' };
  }
  refresh(parsed.data.productId);
  return { ok: true };
}

// ---------- images ----------
const imagesSchema = z.object({
  productId: uuid,
  images: z
    .array(z.object({ id: uuid, path400: z.string().max(300), path800: z.string().max(300), path1600: z.string().max(300) }))
    .min(1)
    .max(8),
});

/**
 * The browser uploads the three compressed renditions straight to the public bucket (guarded by the
 * storage policy that needs products.manage + 2FA). This action records them after verifying the
 * paths belong to this product and the stored files really are images.
 */
export async function recordImagesAction(input: unknown): Promise<ActionResult> {
  const parsed = imagesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid upload.' };
  const { productId, images } = parsed.data;
  const { supabase } = await requireStaffAction('products.manage');

  const { count } = await supabase.from('product_images').select('id', { count: 'exact', head: true }).eq('product_id', productId);
  if ((count ?? 0) + images.length > 8) return { ok: false, error: 'A product can have at most 8 images.' };

  const { data: product } = await supabase.from('products').select('name_en, name_dv').eq('id', productId).maybeSingle();
  if (!product) return { ok: false, error: 'Product not found.' };

  const admin = createAdminClient();
  const rows: Record<string, unknown>[] = [];
  let position = count ?? 0;
  for (const img of images) {
    const prefix = `products/${productId}/${img.id}-`;
    const paths = [img.path400, img.path800, img.path1600];
    if (!paths.every((p) => p.startsWith(prefix) && !p.includes('..'))) return { ok: false, error: 'Invalid file path.' };
    // Verify every rendition is really an image, judged by file content rather than name.
    for (const path of paths) {
      const { data: blob } = await admin.storage.from('product-images').download(path);
      const mime = blob ? sniffMime(Buffer.from(await blob.arrayBuffer())) : null;
      if (!mime || mime === 'application/pdf') return { ok: false, error: 'One of the files is not a valid image.' };
    }
    rows.push({
      product_id: productId,
      path_400: img.path400,
      path_800: img.path800,
      path_1600: img.path1600,
      alt_en: product.name_en,
      alt_dv: product.name_dv,
      position: position++,
    });
  }
  const { error } = await supabase.from('product_images').insert(rows);
  if (error) return { ok: false, error: 'Could not save the images.' };
  await audit(supabase, 'image.add', 'product', productId, { count: rows.length });
  refresh(productId);
  return { ok: true };
}

const imageEditSchema = z.object({ imageId: uuid, productId: uuid, alt_en: z.string().trim().max(200), alt_dv: z.string().trim().max(200), variant_id: uuid.nullable() });
export async function updateImageAction(input: unknown): Promise<ActionResult> {
  const parsed = imageEditSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  const { supabase } = await requireStaffAction('products.manage');
  const { imageId, productId, ...fields } = parsed.data;
  const { error } = await supabase.from('product_images').update(fields).eq('id', imageId).eq('product_id', productId);
  if (error) return { ok: false, error: 'Could not save.' };
  refresh(productId);
  return { ok: true };
}

const moveSchema = z.object({ imageId: uuid, productId: uuid, direction: z.enum(['up', 'down']) });
export async function moveImageAction(input: unknown): Promise<ActionResult> {
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  const { supabase } = await requireStaffAction('products.manage');
  const { data: imgs } = await supabase.from('product_images').select('id, position').eq('product_id', parsed.data.productId).order('position');
  if (!imgs) return { ok: false, error: 'Not found.' };
  const i = imgs.findIndex((x) => x.id === parsed.data.imageId);
  const j = parsed.data.direction === 'up' ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= imgs.length) return { ok: true };
  [imgs[i], imgs[j]] = [imgs[j], imgs[i]];
  await Promise.all(imgs.map((x, idx) => supabase.from('product_images').update({ position: idx }).eq('id', x.id)));
  refresh(parsed.data.productId);
  return { ok: true };
}

export async function deleteImageAction(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ imageId: uuid, productId: uuid }).safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  const { supabase } = await requireStaffAction('products.manage');
  const { data: img } = await supabase.from('product_images').select('path_400, path_800, path_1600').eq('id', parsed.data.imageId).eq('product_id', parsed.data.productId).maybeSingle();
  if (!img) return { ok: false, error: 'Not found.' };
  await supabase.from('product_images').delete().eq('id', parsed.data.imageId);
  await supabase.storage.from('product-images').remove([img.path_400, img.path_800, img.path_1600]);
  await audit(supabase, 'image.delete', 'product', parsed.data.productId);
  refresh(parsed.data.productId);
  return { ok: true };
}

// ---------- categories ----------
const categorySchema = z.object({
  name_en: z.string().trim().min(2).max(100),
  name_dv: z.string().trim().max(100).default(''),
  parent_id: uuid.nullable(),
  sort_order: z.coerce.number().int().min(0).max(10000).optional(), // blank = automatic
  active: z.boolean(),
});

export async function saveCategoryAction(categoryId: string | null, _prev: ActionResult, fd: FormData): Promise<ActionResult> {
  if (categoryId && !uuid.safeParse(categoryId).success) return { ok: false, error: 'Invalid request.' };
  const { supabase } = await requireStaffAction('products.manage');
  const parsed = categorySchema.safeParse({
    name_en: fd.get('name_en'),
    name_dv: fd.get('name_dv') ?? '',
    parent_id: fd.get('parent_id') ? String(fd.get('parent_id')) : null,
    sort_order: String(fd.get('sort_order') ?? '').trim() === '' ? undefined : fd.get('sort_order'),
    active: fd.get('active') === 'on',
  });
  if (!parsed.success) return { ok: false, error: 'Check the category name.' };
  if (categoryId && parsed.data.parent_id === categoryId) return { ok: false, error: 'A category cannot be its own parent.' };

  if (parsed.data.parent_id) {
    // Two levels deep in v1: the chosen parent must itself be a top-level category.
    const { data: parent } = await supabase.from('categories').select('parent_id').eq('id', parsed.data.parent_id).maybeSingle();
    if (!parent || parent.parent_id) return { ok: false, error: 'Categories can only be two levels deep.' };
  }

  if (categoryId) {
    // A blank sort order keeps the current number.
    const { sort_order: keepOrder, ...rest } = parsed.data;
    const { error } = await supabase.from('categories').update(keepOrder === undefined ? rest : parsed.data).eq('id', categoryId);
    if (error) return { ok: false, error: 'Could not save.' };
    await audit(supabase, 'category.update', 'category', categoryId);
  } else {
    const { data: existing } = await supabase.from('categories').select('slug');
    const taken = new Set((existing ?? []).map((c) => c.slug));
    let slug = slugify(parsed.data.name_en) || 'category';
    for (let n = 2; taken.has(slug); n++) slug = `${slugify(parsed.data.name_en) || 'category'}-${n}`;
    // New categories get the next number automatically when the sort order is left blank.
    const { data: last } = await supabase.from('categories').select('sort_order').order('sort_order', { ascending: false }).limit(1).maybeSingle();
    const sort_order = parsed.data.sort_order ?? (last?.sort_order ?? 0) + 1;
    const { data, error } = await supabase.from('categories').insert({ ...parsed.data, sort_order, slug }).select('id').single();
    if (error || !data) return { ok: false, error: 'Could not create.' };
    await audit(supabase, 'category.create', 'category', data.id);
  }
  revalidatePath('/admin/categories');
  revalidatePath('/products');
  revalidatePath('/');
  return { ok: true };
}


/** The browser uploads one 400px rendition to `categories/<id>/…`; this records it after checking the path and file content. */
export async function setCategoryImageAction(categoryId: string, path: string | null): Promise<ActionResult> {
  if (!uuid.safeParse(categoryId).success) return { ok: false, error: 'Invalid request.' };
  const { supabase } = await requireStaffAction('products.manage');
  if (path !== null) {
    if (!path.startsWith(`categories/${categoryId}/`) || path.includes('..')) return { ok: false, error: 'Invalid file path.' };
    const admin = createAdminClient();
    const { data: blob } = await admin.storage.from('product-images').download(path);
    const mime = blob ? sniffMime(Buffer.from(await blob.arrayBuffer())) : null;
    if (!mime || mime === 'application/pdf') return { ok: false, error: 'The file is not a valid image.' };
  }
  const { error } = await supabase.from('categories').update({ image_path: path }).eq('id', categoryId);
  if (error) return { ok: false, error: 'Could not save.' };
  await audit(supabase, 'category.image', 'category', categoryId);
  revalidatePath('/admin/categories');
  revalidatePath('/');
  return { ok: true };
}
