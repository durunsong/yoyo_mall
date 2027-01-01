import { publicRead } from '@/lib/server/public-cache';
import 'server-only';

import { cache as requestCache } from 'react';
import { localeCode, legacyLocale } from '@/lib/i18n/publication';
import { validatePack, fillMissing } from '@/lib/i18n/language-pack';
import path from 'path';
import { isLocale } from '@/lib/i18n/locale';
import { promises as fs } from 'fs';
import type { TranslationDictionary } from '@/lib/i18n/dictionary';

const cache = new Map<string, TranslationDictionary>();
const LOCALES_DIR = path.join(process.cwd(), 'public', 'locales');

async function readDictionaryFile(locale: string, namespace: string) {
  if (!isLocale(locale) || !namespaces.includes(namespace))
    throw new Error('INVALID_DICTIONARY');
  const key = `${locale}:${namespace}`;
  if (cache.has(key)) {
    return cache.get(key)!;
  }

  const filePath = path.join(LOCALES_DIR, locale, `${namespace}.json`);
  try {
    const content = await fs.readFile(filePath, 'utf-8');
    const parsed = JSON.parse(content) as TranslationDictionary;
    cache.set(key, parsed);
    return parsed;
  } catch (error) {
    console.warn(`[i18n] Failed to load ${locale}/${namespace}.json`, error);
    cache.set(key, {});
    return {};
  }
}

export const namespaces = [
  'account',
  'admin',
  'auth',
  'cart',
  'checkout',
  'common',
  'error',
  'home',
  'layout',
  'navigation',
  'orders',
  'product',
];

export const storefrontNamespaces = namespaces.filter(ns => ns !== 'admin');

export async function basePack(locale = 'en-US') {
  return Object.fromEntries(
    await Promise.all(
      storefrontNamespaces.map(
        async ns => [ns, await readDictionaryFile(locale, ns)] as const,
      ),
    ),
  );
}

// Pin one head per render. Publishing or rolling back expires the public snapshot;
// draft previews never enter this cache.
const readHead = requestCache(publicRead('pack-head', ['packs'], async (locale: string) => {
  const { prisma } = await import('@/lib/prisma');
  return prisma.languagePackHead.findUnique({
    where: { locale },
    select: { packId: true },
  });
}));
const readVersion = requestCache(publicRead('pack-content', ['packs'], async (locale: string, id: string) => {
  const { prisma } = await import('@/lib/prisma');
  const pack = await prisma.languagePack.findFirst({
    where: { id, locale },
    select: { content: true },
  });
  if (!pack) return null;
  const report = validatePack(await basePack(), pack.content);
  return report.errors.length ? null : report;
}));

export async function releasedPack(locale: string) {
  if (!localeCode.safeParse(locale).success || isLocale(locale)) return null;
  const head = await readHead(locale);
  if (!head) return null;
  const report = await readVersion(locale, head.packId);
  return report && { id: head.packId, ...report };
}

export async function dictionarySnapshot(locale: string, requested: string[]) {
  const code = legacyLocale(locale) ?? 'en-US';
  const selected = requested.filter(ns => namespaces.includes(ns));
  let version = 'builtin';
  let bundle: Record<string, TranslationDictionary> = {};
  if (!isLocale(code)) {
    const pack = await releasedPack(code);
    if (pack) {
      version = pack.id;
      bundle = pack.dictionaries;
      if (pack.missing.length) {
        const { storefrontSettings } = await import('./storefront-locale');
        const settings = await storefrontSettings();
        const fallback =
          settings.languageFallbacks?.[code] ?? settings.defaultLanguage;
        if (
          fallback !== code &&
          fallback !== 'en-US' &&
          settings.availableLanguages?.includes(fallback)
        ) {
          const other = await releasedPack(fallback);
          const values =
            other?.dictionaries ??
            (isLocale(fallback) ? await basePack(fallback) : null);
          if (values) {
            version += '.' + (other?.id ?? fallback);
            bundle = fillMissing(bundle, values, pack.missing);
          }
        }
      }
    }
  }
  const builtin = isLocale(code) ? code : 'en-US';
  const dictionaries = Object.fromEntries(
    await Promise.all(
      selected.map(
        async ns =>
          [ns, bundle[ns] ?? (await readDictionaryFile(builtin, ns))] as const,
      ),
    ),
  );
  return { version, dictionaries };
}

export async function getDictionary(locale: string, namespace: string) {
  return (
    (await dictionarySnapshot(locale, [namespace])).dictionaries[namespace] ??
    {}
  );
}
export async function getDictionaries(locale: string, requested: string[]) {
  return (await dictionarySnapshot(locale, requested)).dictionaries;
}

export function completeDictionary(
  reference: unknown,
  candidate: unknown,
): boolean {
  if (typeof reference === 'string')
    return (
      !!reference.trim() && typeof candidate === 'string' && !!candidate.trim()
    );
  if (
    !reference ||
    typeof reference !== 'object' ||
    !candidate ||
    typeof candidate !== 'object'
  )
    return false;
  const entries = Object.entries(reference);
  return (
    entries.length > 0 &&
    entries.every(([key, value]) =>
      completeDictionary(value, (candidate as Record<string, unknown>)[key]),
    )
  );
}

// Read the packaged dictionaries directly: the storefront loader can substitute English.
export async function hasDictionaries(
  locale: import('@/lib/i18n/locale').Locale,
) {
  if (!isLocale(locale)) {
    try {
      return !!(await releasedPack(locale));
    } catch {
      return false;
    }
  }
  const reference = locale === 'zh-CN' ? 'en-US' : 'zh-CN';
  const checks = await Promise.all(
    namespaces.map(async ns => {
      const [base, actual] = await Promise.all([
        readDictionaryFile(reference, ns),
        readDictionaryFile(locale, ns),
      ]);
      return completeDictionary(base, actual);
    }),
  );
  return checks.every(Boolean);
}
