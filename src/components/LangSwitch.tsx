'use client';
import { useRouter } from 'next/navigation';
import type { Lang } from '@/i18n';

/** Maldives flag: red field, green panel, white crescent. Drawn as SVG because Windows has no flag emoji. */
function MaldivesFlag() {
  return (
    <svg viewBox="0 0 30 20" width="24" height="16" aria-hidden className="rounded-sm border border-black/10">
      <rect width="30" height="20" fill="#D21034" />
      <rect x="5" y="4" width="20" height="12" fill="#007E3A" />
      <circle cx="16" cy="10" r="3.6" fill="#fff" />
      <circle cx="17.2" cy="10" r="3" fill="#007E3A" />
    </svg>
  );
}

function UkFlag() {
  return (
    <svg viewBox="0 0 60 40" width="24" height="16" aria-hidden className="rounded-sm border border-black/10">
      <rect width="60" height="40" fill="#012169" />
      <path d="M0 0L60 40M60 0L0 40" stroke="#fff" strokeWidth="8" />
      <path d="M0 0L60 40M60 0L0 40" stroke="#C8102E" strokeWidth="3" />
      <path d="M30 0V40M0 20H60" stroke="#fff" strokeWidth="12" />
      <path d="M30 0V40M0 20H60" stroke="#C8102E" strokeWidth="7" />
    </svg>
  );
}

export function LangSwitch({ lang, label }: { lang: Lang; label: string }) {
  const router = useRouter();
  const next: Lang = lang === 'dv' ? 'en' : 'dv';
  return (
    <button
      type="button"
      className="flex items-center gap-2 text-sm font-medium text-brand-700 hover:underline"
      onClick={() => {
        document.cookie = `lang=${next}; path=/; max-age=31536000; samesite=lax`;
        router.refresh();
      }}
    >
      {next === 'dv' ? <MaldivesFlag /> : <UkFlag />}
      {label}
    </button>
  );
}
