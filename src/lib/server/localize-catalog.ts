import { resolveLocale } from '@/lib/i18n/locale';
import 'server-only';
import type { Prisma } from '@prisma/client';
import type { Locale } from '@/lib/i18n/locale';
import { prisma } from '@/lib/prisma';
import { applyTranslations, collectFields, type Root } from './catalog-content';
import { localizeMaterials, localizeTags } from '@/lib/catalog-tags';
import { storefrontFields } from './storefront-fields';
import {
  requestLanguage,
  storefrontLocale,
  storefrontSettings,
} from './storefront-locale';

// Resolve before taking a transaction connection; never borrow another during a write.
export async function shoppingLanguage(
  choice?: string,
  accept?: string | null,
) {
  const { defaultLanguage, availableLanguages } = await storefrontSettings();
  const fallback = resolveLocale(
    undefined,
    undefined,
    defaultLanguage,
    availableLanguages,
  );
  const target = await requestLanguage(choice, accept);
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
  const target = language?.target ?? (await storefrontLocale());
  const fallback =
    language?.fallback ?? (await storefrontSettings()).defaultLanguage;
  if (translations.length)
    applyTranslations(fields, translations, target, fallback);
  if (kind === 'product')
    for (const row of rows as Array<{ tags?: string[]; materials?: string[] }>) {
      if (row.tags) row.tags = localizeTags(row.tags, target);
      if (row.materials)
        row.materials = localizeMaterials(row.materials, target);
    }
}
