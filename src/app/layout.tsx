import type { Metadata } from 'next';
import Link from 'next/link';
import { Noto_Sans_Thaana } from 'next/font/google';
import './globals.css';
import { getT } from '@/i18n';
import { LangSwitch } from '@/components/LangSwitch';
import { CartBadge } from '@/components/CartBadge';
import { createClient } from '@/lib/supabase/server';

// Downloaded and self-hosted by Next at build time, so no request goes to Google when visitors load the site.
const thaana = Noto_Sans_Thaana({ display: 'swap', preload: false, variable: '--font-thaana' });

export const metadata: Metadata = {
  title: 'Stallion Fresh',
  description: 'Shop online and have it delivered to your island.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { t, lang, dir } = await getT();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <html lang={lang === 'dv' ? 'dv' : 'en'} dir={dir} className={thaana.variable}>
      <body className="min-h-screen flex flex-col font-sans" style={{ fontFamily: lang === 'dv' ? "'ThaanaLocal', var(--font-thaana), system-ui, sans-serif" : undefined }}>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">
          {t('skip_content')}
        </a>
        <header className="border-b border-gray-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
            <Link href="/" className="text-xl font-bold text-brand-700">
              {t('brand')}
            </Link>
            <nav className="flex flex-wrap items-center gap-1 text-sm sm:gap-2">
              <Link href="/products" className="nav-link">{t('nav_products')}</Link>
              <Link href="/track" className="nav-link hidden sm:inline-flex">
                {t('nav_track')}
              </Link>
              <Link href="/cart" className="nav-link relative">
                {t('nav_cart')}
                <CartBadge />
              </Link>
              {user ? (
                <Link href="/account" className="nav-link">{t('nav_account')}</Link>
              ) : (
                <Link href="/login" className="nav-link">{t('nav_login')}</Link>
              )}
              <LangSwitch lang={lang} label={t('lang_switch')} />
            </nav>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
          {children}
        </main>
        <footer className="border-t border-gray-200 bg-white py-6 text-center text-sm text-gray-500">
          <nav className="mb-2 flex flex-wrap justify-center gap-x-4 gap-y-1" aria-label="Information">
            <Link href="/about">{t('foot_about')}</Link>
            <Link href="/delivery">{t('foot_delivery')}</Link>
            <Link href="/contact">{t('foot_contact')}</Link>
            <Link href="/privacy">{t('foot_privacy')}</Link>
            <Link href="/terms">{t('foot_terms')}</Link>
          </nav>
          <p>{t('delivery_note')}</p>
          <p>
            © {new Date().toLocaleDateString('en-CA', { timeZone: 'Indian/Maldives' }).slice(0, 4)} {t('brand')}. {t('footer_text')}
          </p>
        </footer>
      </body>
    </html>
  );
}
