import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';

/**
 * Handles email links (confirm sign-up, staff invite, password reset) using Supabase's
 * recommended server-side pattern. In the Supabase dashboard, point each email template at:
 *   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=<signup|invite|recovery>&next=<path>
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const rawNext = searchParams.get('next') ?? '/';
  // Only allow same-site redirects. Resolve the value the way a browser would and compare origins:
  // a prefix check alone is bypassable ("/\evil.com" is parsed as "//evil.com").
  let next = '/';
  try {
    const dest = new URL(rawNext, origin);
    if (dest.origin === origin) next = dest.pathname + dest.search;
  } catch {
    next = '/';
  }

  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(next, origin));
  }
  return NextResponse.redirect(new URL('/login?e=link', origin));
}
