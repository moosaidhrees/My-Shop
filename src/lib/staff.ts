import 'server-only';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { can, isRole, type Permission, type Role } from '@/lib/rbac';
import { getIp } from '@/lib/request';

export interface Staff {
  userId: string;
  email: string;
  fullName: string;
  role: Role;
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type StaffAuth =
  | { ok: true; supabase: Supabase; staff: Staff }
  | { ok: false; reason: 'login' | 'noaccess' | 'mfa' | 'forbidden' };

/**
 * Server-side authorization for staff. Requires: a signed-in user, an active staff profile,
 * a two-factor (aal2) session, and (optionally) a permission. Row Level Security re-checks all of this.
 */
export async function authorizeStaff(perm?: Permission): Promise<StaffAuth> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, reason: 'login' };

  const { data: profile } = await supabase
    .from('staff_profiles')
    .select('email, full_name, role, active')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile || !profile.active || !isRole(profile.role)) return { ok: false, reason: 'noaccess' };

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== 'aal2') return { ok: false, reason: 'mfa' };

  const staff: Staff = { userId: user.id, email: profile.email, fullName: profile.full_name, role: profile.role };
  if (perm && !can(staff.role, perm)) return { ok: false, reason: 'forbidden' };
  return { ok: true, supabase, staff };
}

/** For pages and layouts: redirects instead of returning a failure. */
export async function requireStaff(perm?: Permission) {
  const r = await authorizeStaff(perm);
  if (r.ok) return r;
  if (r.reason === 'login') redirect('/admin/login');
  if (r.reason === 'noaccess') redirect('/admin/login?e=noaccess');
  if (r.reason === 'mfa') redirect('/admin/mfa');
  redirect('/admin?e=forbidden');
}

/** For server actions: throws so a failed check can never be ignored. */
export async function requireStaffAction(perm: Permission) {
  const r = await authorizeStaff(perm);
  if (!r.ok) throw new Error(`forbidden:${r.reason}`);
  return r;
}

/** Writes an audit-log row through the database function (checks the caller is active staff). */
export async function audit(
  supabase: Supabase,
  action: string,
  entity: string,
  entityId: string,
  details: Record<string, unknown> = {},
) {
  const ip = await getIp();
  const { error } = await supabase.rpc('write_audit', {
    p_action: action,
    p_entity: entity,
    p_entity_id: entityId,
    p_details: details,
    p_ip: ip,
  });
  if (error) console.error('audit failed', error.message);
}
