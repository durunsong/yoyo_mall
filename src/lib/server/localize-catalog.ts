import 'server-only';
import { prisma } from '@/lib/prisma';
import { isLocale } from '@/lib/i18n/locale';
import { applyTranslations, collectFields, type Root } from './catalog-content';
import { storefrontFields } from './storefront-fields';
import { storefrontLocale, storefrontSettings } from './storefront-locale';

// Modify only freshly selected public rows. No draft or auxiliary translation data in the response.
export async function localizeCatalog(
  kind: Root,
  rows: Parameters<typeof collectFields>[1],
) {
  if (!rows.length || !(await storefrontFields()).catalogTranslations) return;
  const fields = collectFields(kind, rows);
  const resources = [...new Set(fields.map(f => f.resource))];
  const translations = await prisma.catalogTranslation.findMany({
    where: { resource: { in: resources }, published: true },
  });
  if (!translations.length) return;
  const target = await storefrontLocale();
  const { defaultLanguage } = await storefrontSettings();
  applyTranslations(
    fields,
    translations,
    target,
    isLocale(defaultLanguage) ? defaultLanguage : target,
  );
}
