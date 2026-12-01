import { getT } from '@/i18n';
import { TurnstileField } from '@/components/TurnstileField';
import { LookupForm } from './LookupForm';

export default async function TrackLookupPage({ searchParams }: { searchParams: Promise<{ no?: string }> }) {
  const { t } = await getT();
  const { no } = await searchParams;
  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-4 text-2xl font-bold">{t('track_title')}</h1>
      <LookupForm
        defaultOrderNo={no ?? ''}
        turnstile={<TurnstileField />}
        labels={{
          order_no: t('order_no'),
          contact: t('order_or_contact'),
          submit: t('track_lookup'),
          err_not_found: t('err_not_found'),
          err_rate: t('err_rate'),
          err_captcha: t('err_captcha'),
          err_invalid: t('err_invalid'),
        }}
      />
    </div>
  );
}
