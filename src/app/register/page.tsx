import Link from 'next/link';
import { getT } from '@/i18n';
import { TurnstileField } from '@/components/TurnstileField';
import { AuthForm } from '@/components/AuthForm';
import { customerSignUpAction } from '@/actions/auth';

export default async function RegisterPage() {
  const { t } = await getT();
  const labels = Object.fromEntries(
    [
      'full_name', 'email', 'password', 'password_hint', 'create_account', 'check_email',
      'err_invalid', 'err_rate', 'err_captcha', 'err_short', 'err_pwned', 'err_generic',
    ].map((k) => [k, t(k as never)]),
  );
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-bold">{t('register_title')}</h1>
      <AuthForm mode="register" action={customerSignUpAction} turnstile={<TurnstileField />} labels={labels} />
      <p className="text-sm text-gray-600">
        <Link href="/login" className="text-brand-700 hover:underline">{t('nav_login')}</Link>
      </p>
    </div>
  );
}
