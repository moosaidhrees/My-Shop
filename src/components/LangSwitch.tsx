'use client';
import { useRouter } from 'next/navigation';
import type { Lang } from '@/i18n';

export function LangSwitch({ lang, label }: { lang: Lang; label: string }) {
  const router = useRouter();
  const next: Lang = lang === 'dv' ? 'en' : 'dv';
  return (
    <button
      type="button"
      className="text-sm font-medium text-brand-700 hover:underline"
      onClick={() => {
        document.cookie = `lang=${next}; path=/; max-age=31536000; samesite=lax`;
        router.refresh();
      }}
    >
      {label}
    </button>
  );
}
