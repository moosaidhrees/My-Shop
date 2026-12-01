import 'server-only';
import { cookies } from 'next/headers';
import { en, type Key } from './en';
import { dv } from './dv';

export type Lang = 'en' | 'dv';
export type { Key };

const dictionaries: Record<Lang, Record<Key, string>> = { en, dv };

export async function getLang(): Promise<Lang> {
  const v = (await cookies()).get('lang')?.value;
  return v === 'en' || v === 'dv' ? v : 'dv';
}

export async function getT() {
  const lang = await getLang();
  const dict = dictionaries[lang];
  return {
    lang,
    dir: (lang === 'dv' ? 'rtl' : 'ltr') as 'rtl' | 'ltr',
    t: (key: Key): string => dict[key],
  };
}

/** Pick the localized field, falling back to English when the Dhivehi value is empty. */
export function pick(source: object, base: string, lang: Lang): string {
  const row = source as Record<string, unknown>;
  const dvValue = row[`${base}_dv`];
  const enValue = row[`${base}_en`];
  if (lang === 'dv' && typeof dvValue === 'string' && dvValue.trim() !== '') return dvValue;
  return typeof enValue === 'string' ? enValue : '';
}
