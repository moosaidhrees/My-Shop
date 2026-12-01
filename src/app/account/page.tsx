import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getT } from '@/i18n';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { customerSignOutAction } from '@/actions/auth';
import { formatMVR } from '@/lib/money';
import type { Key } from '@/i18n/en';

export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const { t } = await getT();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Make sure a customer profile exists (RLS: a user may only create their own).
  await supabase.from('customer_profiles').upsert(
    { user_id: user.id, full_name: String(user.user_metadata?.full_name ?? '') },
    { onConflict: 'user_id', ignoreDuplicates: true },
  );

  // Once the email is verified, claim earlier guest orders placed with the same email.
  if (user.email && user.email_confirmed_at) {
    await createAdminClient()
      .from('orders')
      .update({ customer_user_id: user.id })
      .eq('email', user.email.toLowerCase())
      .is('customer_user_id', null);
  }

  // Customers have no direct database access to order tables (see RLS); the server reads their
  // orders using the user id from the verified session.
  const { data: orders } = await createAdminClient()
    .from('orders')
    .select('order_no, status, total_laari, created_at')
    .eq('customer_user_id', user.id)
    .order('created_at', { ascending: false });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('account_title')}</h1>
        <form action={customerSignOutAction}>
          <button className="btn-secondary">{t('nav_logout')}</button>
        </form>
      </div>
      <p className="text-sm text-gray-600">{user.email}</p>

      <section className="card p-5">
        <h2 className="mb-3 font-semibold">{t('my_orders')}</h2>
        {!orders || orders.length === 0 ? (
          <p className="text-sm text-gray-600">{t('no_orders')}</p>
        ) : (
          <ul className="divide-y">
            {orders.map((o) => (
              <li key={o.order_no} className="flex items-center justify-between py-2 text-sm">
                <Link href={`/track/${o.order_no}`} className="font-medium text-brand-700 hover:underline">
                  {o.order_no}
                </Link>
                <span>{t(`status_${o.status}` as Key)}</span>
                <span>{formatMVR(o.total_laari)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
