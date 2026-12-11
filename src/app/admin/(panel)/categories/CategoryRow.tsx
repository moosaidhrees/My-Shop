'use client';
import { useActionState, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserSupabase } from '@/lib/supabase/client';
import { compressProductImage, MAX_PRODUCT_UPLOAD_BYTES } from '@/lib/image';
import { setCategoryImageAction } from '@/actions/admin-products';
import { publicUrl } from '@/lib/types';
import type { ActionResult } from '@/actions/admin-orders';

interface Props {
  category: { id: string; name_en: string; name_dv: string; parent_id: string | null; sort_order: number; active: boolean; image_path?: string | null } | null;
  parents: { id: string; name_en: string }[];
  canManage: boolean;
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
}

export function CategoryRow({ category, parents, canManage, action }: Props) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(action, { ok: false });
  const disabled = !canManage;
  const router = useRouter();
  const [imgBusy, setImgBusy] = useState(false);
  const [imgMsg, setImgMsg] = useState<string | null>(null);

  async function uploadImage(file: File) {
    if (!category) return;
    setImgBusy(true);
    setImgMsg(null);
    try {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a JPEG, PNG or WebP image.');
      if (file.size > MAX_PRODUCT_UPLOAD_BYTES) throw new Error('Larger than 15 MB.');
      const { r400 } = await compressProductImage(file);
      const path = `categories/${category.id}/${crypto.randomUUID()}-400.webp`;
      const { error } = await createBrowserSupabase().storage.from('product-images').upload(path, r400.blob, { contentType: r400.blob.type || 'image/webp', cacheControl: '31536000', upsert: false });
      if (error) throw new Error(`Upload failed: ${error.message}`);
      const res = await setCategoryImageAction(category.id, path);
      if (!res.ok) throw new Error(res.error ?? 'Could not save.');
      setImgMsg('Photo saved.');
      router.refresh();
    } catch (e) {
      setImgMsg(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setImgBusy(false);
    }
  }
  return (
    <form action={formAction} className="card grid gap-3 p-4 sm:grid-cols-6">
      <div className="sm:col-span-2">
        <label className="label">Name (English)</label>
        <input name="name_en" required minLength={2} maxLength={100} defaultValue={category?.name_en} disabled={disabled} className="input" />
      </div>
      <div className="sm:col-span-2">
        <label className="label">Name (Dhivehi)</label>
        <input name="name_dv" dir="rtl" maxLength={100} defaultValue={category?.name_dv} disabled={disabled} className="input" />
      </div>
      <div className="sm:col-span-2">
        <label className="label">Parent</label>
        <select name="parent_id" defaultValue={category?.parent_id ?? ''} disabled={disabled} className="input">
          <option value="">— top level —</option>
          {parents.map((p) => <option key={p.id} value={p.id}>{p.name_en}</option>)}
        </select>
      </div>
      <div>
        <label className="label">{category ? 'Sort order' : 'Sort order (blank = automatic)'}</label>
        <input name="sort_order" type="number" min={0} defaultValue={category?.sort_order} placeholder={category ? undefined : 'Auto'} disabled={disabled} className="input" />
      </div>
      <label className="flex items-center gap-2 self-end pb-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={category ? category.active : true} disabled={disabled} /> Active
      </label>
      {category && (
        <div className="flex items-center gap-3 sm:col-span-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {publicUrl(category.image_path ?? null) ? <img src={publicUrl(category.image_path ?? null) ?? ''} alt="" className="h-14 w-14 rounded-full object-cover" /> : <div className="h-14 w-14 rounded-full bg-brand-50" aria-hidden />}
          {canManage && (
            <div className="space-y-1">
              <label className="label" htmlFor={`cimg-${category.id}`}>Photo</label>
              <input id={`cimg-${category.id}`} type="file" accept="image/jpeg,image/png,image/webp" disabled={imgBusy}
                className="block text-sm file:me-3 file:rounded-lg file:border-0 file:bg-brand-600 file:px-3 file:py-1 file:text-white"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadImage(f); e.target.value = ''; }} />
              {imgBusy && <p className="text-xs text-gray-600">Uploading…</p>}
              {imgMsg && <p className="text-xs text-brand-700">{imgMsg}</p>}
            </div>
          )}
        </div>
      )}
      {canManage && (
        <div className="flex items-end gap-3 sm:col-span-4">
          <button className="btn-primary" disabled={pending}>{category ? 'Save' : 'Add'}</button>
          {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
          {state.ok && <p role="status" className="text-sm text-brand-700">Saved</p>}
        </div>
      )}
    </form>
  );
}
