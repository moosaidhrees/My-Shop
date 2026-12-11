'use client';
import { useActionState } from 'react';
import type { ActionResult } from '@/actions/admin-orders';

interface Props {
  category: { id: string; name_en: string; name_dv: string; parent_id: string | null; sort_order: number; active: boolean } | null;
  parents: { id: string; name_en: string }[];
  canManage: boolean;
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
}

export function CategoryRow({ category, parents, canManage, action }: Props) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(action, { ok: false });
  const disabled = !canManage;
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
