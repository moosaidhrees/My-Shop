import Link from 'next/link';
import { getT } from '@/i18n';
import { TurnstileField } from '@/components/TurnstileField';
import { AuthForm } from '@/components/AuthForm';
import { customerSignInAction } from '@/actions/auth';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { t } = await getT();
  const { e } = await searchParams;
  const labels = Object.fromEntries(
    ['email', 'password', 'sign_in', 'err_invalid', 'err_credentials', 'err_rate', 'err_captcha', 'err_generic'].map((k) => [k, t(k as never)]),
  );
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-bold">{t('login_title')}</h1>
      {e === 'link' && <p role="alert" className="text-sm text-red-600">{t('link_invalid')}</p>}
      <AuthForm mode="login" action={customerSignInAction} turnstile={<TurnstileField />} labels={labels} />
      <p className="text-sm text-gray-600">
        <Link href="/register" className="text-brand-700 hover:underline">{t('nav_register')}</Link>
      </p>
    </div>
  );
}
