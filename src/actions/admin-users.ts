'use server';
import { randomInt } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireStaffAction, audit } from '@/lib/staff';
import { createAdminClient } from '@/lib/supabase/admin';
import { ROLES } from '@/lib/rbac';
import { uuid } from '@/lib/validation';
import type { ActionResult } from './admin-orders';

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  full_name: z.string().trim().min(2).max(100),
  role: z.enum(ROLES),
});

/**
 * Staff are added by invitation only: there is no public staff sign-up.
 * The invitee gets an email link, chooses a password, then enrolls two-factor authentication.
 */
export async function inviteStaffAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, staff } = await requireStaffAction('users.manage');
  const parsed = inviteSchema.safeParse({ email: fd.get('email'), full_name: fd.get('full_name'), role: fd.get('role') });
  if (!parsed.success) return { ok: false, error: 'Enter a valid email, a name and a role.' };
  const { email, full_name, role } = parsed.data;

  const admin = createAdminClient();
  const { data: existing } = await admin.from('staff_profiles').select('user_id').eq('email', email).maybeSingle();
  if (existing) return { ok: false, error: 'That person is already on the team.' };

  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name },
    redirectTo: `${(process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')}/admin/set-password`,
  });
  if (error || !data.user) {
    return { ok: false, error: /already|registered/i.test(error?.message ?? '') ? 'That email already has an account. Use a different email.' : 'Could not send the invitation.' };
  }

  const { error: insErr } = await admin.from('staff_profiles').insert({ user_id: data.user.id, email, full_name, role, active: true });
  if (insErr) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { ok: false, error: 'Could not create the staff record.' };
  }
  await audit(supabase, 'staff.invite', 'staff', data.user.id, { email, role, by: staff.email });
  revalidatePath('/admin/users');
  return { ok: true };
}

export type CreateStaffResult = ActionResult & { password?: string; email?: string };

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
function generatePassword(len = 14): string {
  let out = '';
  for (let i = 0; i < len; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out + '#' + randomInt(10, 99); // always has upper, lower, digit and a symbol
}

/**
 * Creates a staff account directly (no email needed): the password is either generated here and shown once,
 * or chosen by the admin. The new member signs in, then sets up two-factor authentication.
 */
export async function createStaffAction(_prev: CreateStaffResult, fd: FormData): Promise<CreateStaffResult> {
  const { supabase, staff } = await requireStaffAction('users.manage');
  const parsed = inviteSchema.safeParse({ email: fd.get('email'), full_name: fd.get('full_name'), role: fd.get('role') });
  if (!parsed.success) return { ok: false, error: 'Enter a valid email, a name and a role.' };
  const { email, full_name, role } = parsed.data;

  const custom = fd.get('password_mode') === 'custom';
  let password: string;
  if (custom) {
    password = String(fd.get('password') ?? '');
    if (password.length < 12 || password.length > 72) return { ok: false, error: 'Password must be 12 to 72 characters.' };
  } else {
    password = generatePassword();
  }

  const admin = createAdminClient();
  const { data: existing } = await admin.from('staff_profiles').select('user_id').eq('email', email).maybeSingle();
  if (existing) return { ok: false, error: 'That person is already on the team.' };

  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } });
  if (error || !data.user) {
    return { ok: false, error: /already|registered/i.test(error?.message ?? '') ? 'That email already has an account. Use a different email.' : 'Could not create the account.' };
  }
  const { error: insErr } = await admin.from('staff_profiles').insert({ user_id: data.user.id, email, full_name, role, active: true });
  if (insErr) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { ok: false, error: 'Could not create the staff record.' };
  }
  await audit(supabase, 'staff.create', 'staff', data.user.id, { email, role, by: staff.email, generated: !custom });
  revalidatePath('/admin/users');
  return custom ? { ok: true, email } : { ok: true, email, password };
}

const roleSchema = z.object({ userId: uuid, role: z.enum(ROLES) });
export async function changeStaffRoleAction(input: unknown): Promise<ActionResult> {
  const parsed = roleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  const { supabase } = await requireStaffAction('users.manage');
  // RLS (users.manage) and the last-Super-Admin trigger both protect this update.
  const { error } = await supabase.from('staff_profiles').update({ role: parsed.data.role }).eq('user_id', parsed.data.userId);
  if (error) return { ok: false, error: error.message.includes('last_super_admin') ? 'There must always be at least one active Super Admin.' : 'Could not change the role.' };
  await audit(supabase, 'staff.role', 'staff', parsed.data.userId, { role: parsed.data.role });
  revalidatePath('/admin/users');
  return { ok: true };
}

const activeSchema = z.object({ userId: uuid, active: z.boolean() });
export async function setStaffActiveAction(input: unknown): Promise<ActionResult> {
  const parsed = activeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  const { supabase, staff } = await requireStaffAction('users.manage');
  if (parsed.data.userId === staff.userId && !parsed.data.active) return { ok: false, error: 'You cannot deactivate your own account.' };

  const { error } = await supabase.from('staff_profiles').update({ active: parsed.data.active }).eq('user_id', parsed.data.userId);
  if (error) return { ok: false, error: error.message.includes('last_super_admin') ? 'There must always be at least one active Super Admin.' : 'Could not update the account.' };

  const admin = createAdminClient();
  await admin.auth.admin.updateUserById(parsed.data.userId, { ban_duration: parsed.data.active ? 'none' : '876000h' });
  if (!parsed.data.active) await admin.rpc('admin_kill_sessions', { p_user: parsed.data.userId }); // ends sessions immediately
  await audit(supabase, parsed.data.active ? 'staff.reactivate' : 'staff.deactivate', 'staff', parsed.data.userId);
  revalidatePath('/admin/users');
  return { ok: true };
}

export async function forceSignOutAction(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ userId: uuid }).safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  const { supabase } = await requireStaffAction('users.manage');
  const { error } = await createAdminClient().rpc('admin_kill_sessions', { p_user: parsed.data.userId });
  if (error) return { ok: false, error: 'Could not sign the user out.' };
  await audit(supabase, 'staff.force_signout', 'staff', parsed.data.userId);
  return { ok: true };
}

export async function setCustomerActiveAction(input: unknown): Promise<ActionResult> {
  const parsed = activeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  const { supabase } = await requireStaffAction('users.manage');
  const { error } = await supabase.from('customer_profiles').update({ active: parsed.data.active }).eq('user_id', parsed.data.userId);
  if (error) return { ok: false, error: 'Could not update the account.' };
  const admin = createAdminClient();
  await admin.auth.admin.updateUserById(parsed.data.userId, { ban_duration: parsed.data.active ? 'none' : '876000h' });
  if (!parsed.data.active) await admin.rpc('admin_kill_sessions', { p_user: parsed.data.userId });
  await audit(supabase, parsed.data.active ? 'customer.reactivate' : 'customer.deactivate', 'customer', parsed.data.userId);
  revalidatePath('/admin/users');
  return { ok: true };
}


const deleteSchema = z.object({ userId: uuid });

/** Permanently deletes a staff account (sign-in and profile). Needs users.manage; you cannot delete yourself. */
export async function deleteStaffAction(input: unknown): Promise<ActionResult> {
  const parsed = deleteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  const { supabase, staff } = await requireStaffAction('users.manage');
  if (parsed.data.userId === staff.userId) return { ok: false, error: 'You cannot delete your own account.' };

  const admin = createAdminClient();
  const { data: target } = await admin.from('staff_profiles').select('email, role').eq('user_id', parsed.data.userId).maybeSingle();
  if (!target) return { ok: false, error: 'Staff member not found.' };

  // The database trigger refuses to remove the last active Super Admin.
  const { error: delProfile } = await admin.from('staff_profiles').delete().eq('user_id', parsed.data.userId);
  if (delProfile) return { ok: false, error: delProfile.message.includes('last_super_admin') ? 'There must always be at least one active Super Admin.' : 'Could not delete.' };
  const { error } = await admin.auth.admin.deleteUser(parsed.data.userId);
  if (error) return { ok: false, error: 'Profile removed, but the sign-in could not be deleted. Try again.' };
  await audit(supabase, 'staff.delete', 'staff', parsed.data.userId, { email: target.email, role: target.role, by: staff.email });
  revalidatePath('/admin/users');
  return { ok: true };
}

/** Permanently deletes a customer account. Their past orders stay (the link to the account is cleared). */
export async function deleteCustomerAction(input: unknown): Promise<ActionResult> {
  const parsed = deleteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  const { supabase } = await requireStaffAction('users.manage');
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.deleteUser(parsed.data.userId);
  if (error) return { ok: false, error: 'Could not delete the customer.' };
  await audit(supabase, 'customer.delete', 'customer', parsed.data.userId);
  revalidatePath('/admin/users');
  return { ok: true };
}
