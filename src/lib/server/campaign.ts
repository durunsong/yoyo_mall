import { publicRead } from '@/lib/server/public-cache';
import 'server-only';
import { reviewedMerch } from './merchandising';
import prisma from '@/lib/prisma';
import { copyFor, translationsSchema, type Copy } from '@/lib/i18n/campaign';
import { resolveLocale, type Locale } from '@/lib/i18n/locale';
import { storefrontLocale, storefrontSettings } from './storefront-locale';

export async function campaignLanguages(requested?: string) {
  const settings = await storefrontSettings();
  const fallback = resolveLocale(
    undefined,
    undefined,
    settings.defaultLanguage,
    settings.availableLanguages,
  );
  const locale = resolveLocale(
    requested,
    await storefrontLocale(),
    fallback,
    settings.availableLanguages,
  );
  return { locale, fallback };
}

export async function campaignCopies(resources: string[], requested?: Locale) {
  const result = new Map<string, Copy>();
  if (!resources.length) return result;
  const { locale, fallback } = await campaignLanguages(requested);
  return new Map(await readCopies(resources, locale, fallback));
}

const readCopies = publicRead(
  'campaign-copy',
  ['home', 'translations', 'settings', 'announcements'],
  async (resources: string[], locale: Locale, fallback: Locale) => {
    const result = new Map<string, Copy>();
    const rows = await prisma.campaignCopy
      .findMany({ where: { resource: { in: resources } } })
      .catch((error: unknown) => {
        // Old installations have no side table; never skip other database errors.
        if (
          error &&
          typeof error === 'object' &&
          'code' in error &&
          error.code === 'P2021'
        )
          return [];
        throw error;
      });
    for (const row of rows) {
      const parsed = translationsSchema.safeParse(row.translations);
      if (parsed.success)
        result.set(row.resource, copyFor(parsed.data, locale, fallback));
    }
    for (const [resource, copy] of await reviewedMerch(prisma, locale, {
      resources,
    }))
      result.set(resource, { ...result.get(resource), ...copy });
    return [...result];
  },
);
