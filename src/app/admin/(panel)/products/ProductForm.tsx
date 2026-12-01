'use client';
import { useActionState } from 'react';
import type { ActionResult } from '@/actions/admin-orders';
import type { Product } from '@/lib/types';

interface Props {
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  product?: Product;
  categories: { id: string; name_en: string; parent_id: string | null }[];
  submitLabel: string;
}

export function ProductForm({ action, product, categories, submitLabel }: Props) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(action, { ok: false });
  return (
    <form action={formAction} className="card space-y-4 p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="name_en">Name (English)</label>
          <input id="name_en" name="name_en" required minLength={2} maxLength={200} defaultValue={product?.name_en} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="name_dv">Name (Dhivehi)</label>
          <input id="name_dv" name="name_dv" dir="rtl" maxLength={200} defaultValue={product?.name_dv} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="desc_en">Description (English)</label>
          <textarea id="desc_en" name="desc_en" rows={4} maxLength={5000} defaultValue={product?.desc_en} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="desc_dv">Description (Dhivehi)</label>
          <textarea id="desc_dv" name="desc_dv" dir="rtl" rows={4} maxLength={5000} defaultValue={product?.desc_dv} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="category_id">Category</label>
          <select id="category_id" name="category_id" defaultValue={product?.category_id ?? ''} className="input">
            <option value="">— none —</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.parent_id ? '— ' : ''}{c.name_en}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={product?.status ?? 'draft'} className="input">
            <option value="draft">Draft (hidden)</option>
            <option value="active">Active (visible in the shop)</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="slug">URL slug (optional)</label>
          <input id="slug" name="slug" maxLength={80} defaultValue={product?.slug} placeholder="generated from the name" className="input" />
        </div>
      </div>
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-brand-700">Saved.</p>}
      <button className="btn-primary" disabled={pending}>{submitLabel}</button>
    </form>
  );
}
