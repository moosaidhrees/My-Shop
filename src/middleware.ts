import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '@/lib/supabase/env';

const IDLE_MS = 30 * 60 * 1000; // staff idle timeout
const MAX_MS = 12 * 60 * 60 * 1000; // staff absolute session length

const TIMER_COOKIES = ['fh_seen', 'fh_start'];

/** These cookies are set with path=/admin, so they must be deleted with the same path. */
function clearStaffTimers(res: NextResponse) {
  for (const name of TIMER_COOKIES) res.cookies.set(name, '', { path: '/admin', maxAge: 0 });
}

function buildCsp(nonce: string): string {
  const isProd = process.env.NODE_ENV === 'production';
  const supa = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const supaWs = supa.replace(/^http/, 'ws');
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com${isProd ? '' : " 'unsafe-eval'"}`,
    `style-src 'self' 'unsafe-inline'`,
    // images.pexels.com: free demo product photos only; remove once real photos are uploaded.
    `img-src 'self' data: blob: ${supa} https://images.pexels.com`,
    `font-src 'self' data:`,
    `connect-src 'self' ${supa} ${supaWs} https://challenges.cloudflare.com`,
    `frame-src https://challenges.cloudflare.com`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
    ...(isProd ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}

export async function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce);

  // Headers forwarded to the app. Rebuilt from the request every time so cookies refreshed by
  // Supabase below are visible to Server Components in this same request.
  const forwardHeaders = () => {
    const h = new Headers(request.headers);
    h.set('x-nonce', nonce);
    h.set('Content-Security-Policy', csp);
    return h;
  };

  let response = NextResponse.next({ request: { headers: forwardHeaders() } });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: forwardHeaders() } });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Refreshes the session cookie when needed. Authorization is NOT decided here:
  // every page and action re-checks the user's role on the server.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  if (path.startsWith('/admin')) {
    const isLogin = path === '/admin/login';
    const redirectTo = (reason?: string) => {
      const url = request.nextUrl.clone();
      url.pathname = '/admin/login';
      url.search = reason ? `?e=${reason}` : '';
      const redirect = NextResponse.redirect(url);
      response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
      clearStaffTimers(redirect);
      redirect.headers.set('Content-Security-Policy', csp);
      return redirect;
    };

    // The login page is where every staff session begins: start the idle / absolute timers fresh.
    if (isLogin) clearStaffTimers(response);

    if (!user && !isLogin) return redirectTo();

    if (user && !isLogin) {
      const now = Date.now();
      const seen = Number(request.cookies.get('fh_seen')?.value || 0);
      const start = Number(request.cookies.get('fh_start')?.value || 0);
      if ((seen && now - seen > IDLE_MS) || (start && now - start > MAX_MS)) {
        await supabase.auth.signOut();
        return redirectTo('timeout');
      }
      const opts = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' as const, path: '/admin' };
      response.cookies.set('fh_seen', String(now), opts);
      if (!start) response.cookies.set('fh_start', String(now), opts);
    }
  }

  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)'],
};
