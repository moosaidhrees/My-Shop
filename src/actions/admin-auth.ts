'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { rateLimit } from '@/lib/rate-limit';
import { verifyTurnstile } from '@/lib/turnstile';
import { getIp } from '@/lib/request';
import { checkPassword } from '@/lib/pwned';

export interface StaffAuthState {
  error?: 'invalid' | 'credentials' | 'rate' | 'captcha' | 'noaccess' | 'short' | 'pwned' | 'generic';
}

/** Staff sign-in. Step 1 of 2: password. Step 2 (authenticator code) happens on /admin/mfa. */
export async function staffSignInAction(_prev: StaffAuthState, formData: FormData): Promise<StaffAuthState> {
  const ip = await getIp();
  const email = z.string().trim().toLowerCase().email().safeParse(formData.get('email'));
  const password = String(formData.get('password') ?? '');
  if (!email.success || !password) return { error: 'invalid' };

  // Tight limits on the admin door: 5 attempts per 15 minutes per account and per IP.
  if (!(await rateLimit(`staff-login:${email.data}`, 5, 900)) || !(await rateLimit(`staff-login-ip:${ip}`, 15, 900))) {
    return { error: 'rate' };
  }
  if (!(await verifyTurnstile(String(formData.get('cf-turnstile-response') ?? ''), ip))) return { error: 'captcha' };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.data, password });
  if (error || !data.user) return { error: 'credentials' };

  const { data: profile } = await supabase.from('staff_profiles').select('active').eq('user_id', data.user.id).maybeSingle();
  if (!profile || !profile.active) {
    await supabase.auth.signOut();
    return { error: 'noaccess' };
  }
  redirect('/admin/mfa');
}

export async function staffSignOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const jar = await cookies();
  for (const name of ['fh_seen', 'fh_start']) jar.set(name, '', { path: '/admin', maxAge: 0 });
  redirect('/admin/login');
}

/** Used right after accepting an invitation: the invited person chooses their password. */
export async function setStaffPasswordAction(_prev: StaffAuthState, formData: FormData): Promise<StaffAuthState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login');

  const password = String(formData.get('password') ?? '');
  if (password !== String(formData.get('confirm') ?? '')) return { error: 'invalid' };
  const problem = await checkPassword(password);
  if (problem) return { error: problem };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: 'generic' };
  redirect('/admin/mfa');
}
