import { getLang } from '@/i18n';
import { AdminTranslate } from '@/components/AdminTranslate';

export default async function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <div key={lang} className="mx-auto max-w-md space-y-4 py-10" dir={lang === 'dv' ? 'rtl' : 'ltr'}>
      <p className="text-center text-sm font-semibold uppercase tracking-wide text-brand-700">Stallion Fresh admin</p>
      {children}
      {lang === 'dv' && <AdminTranslate />}
    </div>
  );
}
