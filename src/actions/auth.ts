'use server';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { rateLimit } from '@/lib/rate-limit';
import { verifyTurnstile } from '@/lib/turnstile';
import { getIp } from '@/lib/request';
import { checkPassword } from '@/lib/pwned';

export interface AuthState {
  error?: 'invalid' | 'credentials' | 'rate' | 'captcha' | 'short' | 'pwned' | 'exists' | 'generic';
  info?: 'check_email';
}

const emailSchema = z.string().trim().toLowerCase().email().max(200);

export async function customerSignInAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const ip = await getIp();
  const email = emailSchema.safeParse(formData.get('email'));
  const password = String(formData.get('password') ?? '');
  if (!email.success || !password) return { error: 'invalid' };
  if (!(await rateLimit(`login:${ip}`, 10, 900)) || !(await rateLimit(`login:${email.data}`, 8, 900))) return { error: 'rate' };
  if (!(await verifyTurnstile(String(formData.get('cf-turnstile-response') ?? ''), ip))) return { error: 'captcha' };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: email.data, password });
  if (error) return { error: 'credentials' }; // never reveal whether the email exists
  redirect('/account');
}

export async function customerSignUpAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const ip = await getIp();
  const email = emailSchema.safeParse(formData.get('email'));
  const password = String(formData.get('password') ?? '');
  const fullName = String(formData.get('full_name') ?? '').trim().slice(0, 100);
  if (!email.success || fullName.length < 2) return { error: 'invalid' };
  if (!(await rateLimit(`signup:${ip}`, 5, 3600))) return { error: 'rate' };
  if (!(await verifyTurnstile(String(formData.get('cf-turnstile-response') ?? ''), ip))) return { error: 'captcha' };

  const problem = await checkPassword(password);
  if (problem) return { error: problem };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: email.data,
    password,
    options: { data: { full_name: fullName } },
  });
  // Supabase returns success for existing emails too (to prevent enumeration); show the same message.
  if (error && !/already/i.test(error.message)) return { error: 'generic' };
  return { info: 'check_email' };
}

export async function customerSignOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/');
}
