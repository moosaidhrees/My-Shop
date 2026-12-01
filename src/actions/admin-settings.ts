'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireStaffAction, audit } from '@/lib/staff';
import { mvrToLaari } from '@/lib/money';
import { uuid } from '@/lib/validation';
import type { ActionResult } from './admin-orders';

const settingsSchema = z.object({
  shop_name: z.string().trim().min(1).max(100),
  contact_phone: z.string().trim().max(40),
  contact_email: z.string().trim().max(200),
  bank_name: z.string().trim().max(100),
  bank_account_name: z.string().trim().max(150),
  bank_account_number: z.string().trim().max(60),
  payment_window_hours: z.coerce.number().int().min(1).max(720),
  slip_retention_months: z.coerce.number().int().min(1).max(120),
  low_stock_default: z.coerce.number().int().min(0).max(100000),
  gst_percent: z.coerce.number().min(0).max(50),
  prices_include_gst: z.boolean(),
  gst_number: z.string().trim().max(60),
});

export async function saveSettingsAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireStaffAction('settings.manage');
  const parsed = settingsSchema.safeParse({
    shop_name: fd.get('shop_name'),
    contact_phone: fd.get('contact_phone') ?? '',
    contact_email: fd.get('contact_email') ?? '',
    bank_name: fd.get('bank_name') ?? '',
    bank_account_name: fd.get('bank_account_name') ?? '',
    bank_account_number: fd.get('bank_account_number') ?? '',
    payment_window_hours: fd.get('payment_window_hours'),
    slip_retention_months: fd.get('slip_retention_months'),
    low_stock_default: fd.get('low_stock_default'),
    gst_percent: fd.get('gst_percent') ?? 0,
    prices_include_gst: fd.get('prices_include_gst') === 'on',
    gst_number: fd.get('gst_number') ?? '',
  });
  if (!parsed.success) return { ok: false, error: 'Please check the values (hours, months and GST must be valid numbers).' };

  const { gst_percent, ...rest } = parsed.data;
  const { error } = await supabase
    .from('shop_settings')
    .update({ ...rest, gst_rate_bps: Math.round(gst_percent * 100), updated_at: new Date().toISOString() })
    .eq('id', 1);
  if (error) return { ok: false, error: 'Could not save settings.' };

  // Bank details are sensitive: record that they changed (not the values themselves).
  await audit(supabase, 'settings.update', 'settings', '1', { bank_changed: true, gst_percent });
  revalidatePath('/admin/settings');
  revalidatePath('/checkout');
  return { ok: true };
}

const zoneSchema = z.object({
  atoll: z.string().trim().min(1).max(60),
  island: z.string().trim().max(60),
  active: z.boolean(),
});

export async function saveZoneAction(zoneId: string | null, _prev: ActionResult, fd: FormData): Promise<ActionResult> {
  if (zoneId && !uuid.safeParse(zoneId).success) return { ok: false, error: 'Invalid request.' };
  const { supabase } = await requireStaffAction('settings.manage');
  const parsed = zoneSchema.safeParse({ atoll: fd.get('atoll'), island: fd.get('island') ?? '', active: fd.get('active') === 'on' });
  const fee = mvrToLaari(String(fd.get('fee') ?? ''));
  if (!parsed.success || fee === null) return { ok: false, error: 'Enter an atoll and a valid fee.' };

  const row = { ...parsed.data, fee_laari: fee };
  const { error } = zoneId ? await supabase.from('delivery_zones').update(row).eq('id', zoneId) : await supabase.from('delivery_zones').insert(row);
  if (error) return { ok: false, error: error.code === '23505' ? 'That atoll and island already exists.' : 'Could not save.' };
  await audit(supabase, zoneId ? 'zone.update' : 'zone.create', 'zone', zoneId ?? '', { atoll: row.atoll, island: row.island, fee_laari: fee });
  revalidatePath('/admin/settings');
  revalidatePath('/checkout');
  return { ok: true };
}
