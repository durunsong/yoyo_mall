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
  languageNames?: Record<string, string>;
  preferences?: ShoppingPreferences;
  locale: Locale;
  dictionaries: Record<string, TranslationDictionary>;
}>({ locale: 'en-US', dictionaries: {} });

function confirmedLanguages(preferences?: ShoppingPreferences) {
  return preferences?.confirmed
    ? preferences.markets.find(m => m.country === preferences.country)?.languages
    : undefined;
}

export function useI18n() {
  const { locale, available, languageNames, preferences } = useContext(StorefrontContext);
  const allLanguages = available?.map(code => {
    const builtin = LANGUAGES.find(lang => lang.code === code);
    return { code, name: languageNames?.[code] ?? builtin?.name ?? code, flag: builtin?.flag ?? '' };
  }) ?? LANGUAGES;
  const allowed = confirmedLanguages(preferences);
  const languages = allowed ? allLanguages.filter(l => allowed.includes(l.code)) : allLanguages;
  const router = useRouter();
  const changeLocale = useCallback(
    (next: Locale) => {
      const permitted = confirmedLanguages(preferences);
      if (!isLocale(next, available) || (permitted && !permitted.includes(next)) || next === locale) return;
      document.cookie = `${preferenceKeys(preferences?.owner ?? null).locale}=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
      try {
        if (!preferences?.owner) localStorage.setItem('locale', next);
        localStorage.setItem('shopping:changed', String(Date.now()));
      } catch {
        /* Cookie remains authoritative. */
      }
      const { pathname, search, hash } = window.location;
      const target = switchTarget(pathname, search, next, available);
      if (target !== pathname + search) window.location.assign(target + hash);
      else router.refresh(); // Preserve mounted forms, the selected product and cart.
    },
    [locale, router, available, preferences],
  );
  return {
    locale,
    preferences,
    language: languages.find(lang => lang.code === locale) ?? { code: locale, name: locale, flag: '' },
    languages, allLanguages,
    changeLocale,
    toggleLocale: () => changeLocale(languages[(languages.findIndex(lang => lang.code === locale) + 1) % languages.length]?.code ?? locale),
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
