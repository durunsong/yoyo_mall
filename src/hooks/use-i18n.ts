'use client';

import { preferenceKeys, type ShoppingPreferences } from '@/lib/shopping-preferences';
import { createContext, useCallback, useContext } from 'react';
import { useRouter } from 'next/navigation';
import { translate, type TranslationDictionary } from '@/lib/i18n/dictionary';
import { isLocale, switchTarget, type Locale } from '@/lib/i18n/locale';

export type { Locale };
export interface Language {
  code: Locale;
  name: string;
  flag: string;
}
export const LANGUAGES: Language[] = [
  { code: 'zh-CN', name: '中文', flag: '🇨🇳' },
  { code: 'en-US', name: 'English', flag: '🇺🇸' },
];
export const StorefrontContext = createContext<{
  available?: Locale[];
  preferences?: ShoppingPreferences;
  locale: Locale;
  dictionaries: Record<string, TranslationDictionary>;
}>({ locale: 'en-US', dictionaries: {} });

export function useI18n() {
  const { locale, available, preferences } = useContext(StorefrontContext);
  const languages = available?.flatMap(code => LANGUAGES.filter(lang => lang.code === code)) ?? LANGUAGES;
  const router = useRouter();
  const changeLocale = useCallback(
    (next: Locale) => {
      if (!isLocale(next) || next === locale) return;
      if (available && !available.includes(next)) return;
      document.cookie = `${preferenceKeys(preferences?.owner ?? null).locale}=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
      try {
        if (!preferences?.owner) localStorage.setItem('locale', next);
        localStorage.setItem('shopping:changed', String(Date.now()));
      } catch {
        /* Cookie remains authoritative. */
      }
      const { pathname, search, hash } = window.location;
      const target = switchTarget(pathname, search, next);
      if (target !== pathname + search) window.location.assign(target + hash);
      else router.refresh(); // Preserve mounted forms, the selected product and cart.
    },
    [locale, router, available, preferences],
  );
  return {
    locale,
    preferences,
    language: LANGUAGES.find(lang => lang.code === locale)!,
    languages,
    changeLocale,
    toggleLocale: () => changeLocale(locale === 'en-US' ? 'zh-CN' : 'en-US'),
  };
}

export function useTranslations(namespace = 'common') {
  const { locale, dictionaries, preferences } = useContext(StorefrontContext);
  const dictionary = dictionaries[namespace];
  const t = useCallback(
    (key: string, params?: Record<string, string | number>) =>
      translate(dictionary, key, params) ||
      (locale === 'zh-CN' ? '暂无内容' : 'Unavailable'),
    [dictionary, locale],
  );
  return { t, loading: false, locale, preferences };
}
export const useStaticTranslations = useTranslations;
