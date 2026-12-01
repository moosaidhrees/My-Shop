'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireStaffAction } from '@/lib/staff';
import { createAdminClient } from '@/lib/supabase/admin';
import { notifyCustomer, trackPageLink } from '@/lib/notify';
import { phoneSchema, uuid } from '@/lib/validation';

export interface ActionResult {
  ok: boolean;
  error?: string;
}

const statusSchema = z.object({
  orderId: uuid,
  to: z.enum(['approved', 'rejected', 'delivered', 'pending']), // 'pending' = ask for a new slip
  note: z.string().trim().max(500).default(''),
});

/**
 * Approve / reject / request a new slip / mark delivered.
 * The permission is checked here AND again inside the database function (has_perm), which also
 * enforces the allowed transitions and moves stock atomically.
 */
export async function setOrderStatusAction(input: unknown): Promise<ActionResult> {
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  const { orderId, to, note } = parsed.data;

  const { supabase } = await requireStaffAction('orders.manage');
  const { error } = await supabase.rpc('staff_set_order_status', { p_order: orderId, p_to: to, p_note: note });
  if (error) {
    const m = error.message;
    if (m.includes('note_required')) return { ok: false, error: 'A reason is required.' };
    if (m.includes('invalid_transition')) return { ok: false, error: 'That change is not allowed from the current status.' };
    if (m.includes('forbidden')) return { ok: false, error: 'You do not have permission.' };
    console.error('staff_set_order_status failed', m);
    return { ok: false, error: 'Could not update the order.' };
  }

  const { data: order } = await createAdminClient()
    .from('orders')
    .select('order_no, email, phone, lang, status')
    .eq('id', orderId)
    .single();
  if (order) {
    const event = to === 'pending' ? 'slip_requested' : to;
    await notifyCustomer(order, event, { note: note || undefined, link: trackPageLink(order.order_no) });
  }

  revalidatePath('/admin/orders');
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath('/admin');
  return { ok: true };
}

const editSchema = z.object({
  orderId: uuid,
  internal_notes: z.string().max(2000).optional(),
  customer_name: z.string().trim().min(2).max(100).optional(),
  phone: phoneSchema.optional(),
  address: z.string().trim().min(3).max(300).optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function updateOrderAction(input: unknown): Promise<ActionResult> {
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  const d = parsed.data;

  const { supabase } = await requireStaffAction('orders.manage');
  const { error } = await supabase.rpc('staff_update_order', {
    p_order: d.orderId,
    p_internal_notes: d.internal_notes ?? null,
    p_customer_name: d.customer_name ?? null,
    p_phone: d.phone ?? null,
    p_address: d.address ?? null,
    p_notes: d.notes ?? null,
  });
  if (error) {
    if (error.message.includes('order_locked')) return { ok: false, error: 'Delivery details cannot change after approval.' };
    console.error('staff_update_order failed', error.message);
    return { ok: false, error: 'Could not save.' };
  }
  revalidatePath(`/admin/orders/${d.orderId}`);
  return { ok: true };
}
