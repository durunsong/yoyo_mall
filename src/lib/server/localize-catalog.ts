import { legacyLocale } from '@/lib/i18n/publication';
import { resolveLocale } from '@/lib/i18n/locale';
import 'server-only';
import type { Prisma } from '@prisma/client';
import type { Locale } from '@/lib/i18n/locale';
import { prisma } from '@/lib/prisma';
import { isLocale } from '@/lib/i18n/locale';
import { applyTranslations, collectFields, type Root } from './catalog-content';
import { storefrontFields } from './storefront-fields';
import { storefrontLocale, storefrontSettings } from './storefront-locale';

// Resolve before taking a transaction connection; never borrow another during a write.
export async function shoppingLanguage(choice?: string) {
  const { defaultLanguage, availableLanguages } = await storefrontSettings();
  const fallback = resolveLocale(
    undefined,
    undefined,
    defaultLanguage,
    availableLanguages,
  );
  const target = resolveLocale(
    undefined,
    legacyLocale(choice),
    fallback,
    availableLanguages,
  );
  return { target, fallback };
}

// Modify only freshly selected public rows. No draft or auxiliary translation data in the response.
export async function localizeCatalog(
  kind: Root,
  rows: Parameters<typeof collectFields>[1],
  db: Prisma.TransactionClient = prisma,
  language?: { target: Locale; fallback: Locale },
) {
  if (!rows.length || !(await storefrontFields()).catalogTranslations) return;
  const fields = collectFields(kind, rows);
  const resources = [...new Set(fields.map(f => f.resource))];
  const translations = await db.catalogTranslation.findMany({
    where: { resource: { in: resources }, published: true },
  });
  if (!translations.length) return;
  if (language) {
    applyTranslations(fields, translations, language.target, language.fallback);
    return;
  }
  const target = await storefrontLocale();
  const { defaultLanguage } = await storefrontSettings();
  applyTranslations(
    fields,
    translations,
    target,
    isLocale(defaultLanguage) ? defaultLanguage : target,
  );
}
