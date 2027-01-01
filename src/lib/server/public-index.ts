import 'server-only';
import { cache } from 'react';
import { isLocale, type Locale } from '@/lib/i18n/locale';
import { prisma } from '@/lib/prisma';
import { editableTopics } from '@/lib/navigation/support';
import { serviceLanguages } from './service-copy';
import { serviceReleases } from './service-releases';
import { servicePublication } from './store-service';
import { readPages } from './store-pages';
import { storefrontSettings } from './storefront-locale';
import { storefrontFields } from './storefront-fields';
import { version } from './catalog-content';

export const siteLanguages = cache(
  async (): Promise<Locale[]> =>
    (await storefrontSettings()).availableLanguages ?? ['en-US', 'zh-CN'],
);

// Legacy resources used both site languages. Once a name is managed, fallback copy
// may still be read by a shopper but it is not an independent search result.
export async function catalogLanguages(resources: string[]) {
  const enabled = await siteLanguages();
  const rows =
    resources.length && (await storefrontFields()).catalogTranslations
      ? await prisma.catalogTranslation.findMany({
          where: { field: 'name', resource: { in: resources } },
          select: {
            resource: true,
            locale: true,
            text: true,
            published: true,
            source: true,
            sourceVersion: true,
          },
        })
      : [];
  const names = new Map<string, typeof rows>();
  for (const row of rows) {
    const group = names.get(row.resource) ?? [];
    group.push(row);
    names.set(row.resource, group);
  }
  return (resource: string, original: string) => {
    if (!original.trim()) return [];
    const managed = names.get(resource);
    if (!managed) return enabled.filter(code => isLocale(code));
    return enabled.filter(
      locale =>
        locale === 'zh-CN' ||
        managed.some(
          row =>
            row.locale === locale &&
            row.published &&
            row.text.trim() &&
            (!row.source || row.sourceVersion === version(original)),
        ),
    );
  };
}

export const productLanguages = cache(async (id: string) => {
  const resource = 'product:' + id;
  const [resolve, product] = await Promise.all([
    catalogLanguages([resource]),
    prisma.product.findUnique({ where: { id }, select: { name: true } }),
  ]);
  return product ? resolve(resource, product.name) : [];
});

export const articleLanguages = cache(async () => {
  const enabled = await siteLanguages();
  const pages = await prisma.storePage.findMany({
    where: {
      scope: 'store',
      published: { not: null },
      locale: { in: enabled },
    },
    select: {
      slug: true,
      locale: true,
      published: true,
      versions: { select: { version: true } },
    },
  });
  const result = new Map<string, Locale[]>();
  for (const page of pages) {
    if (!page.versions.some(v => v.version === page.published)) continue;
    const locales = result.get(page.slug) ?? [];
    locales.push(page.locale as Locale);
    result.set(page.slug, locales);
  }
  for (const code of enabled.filter(code => !isLocale(code))) {
    for (const page of await readPages('store', code))
      result.set(page.slug, [
        ...new Set([...(result.get(page.slug) ?? []), code]),
      ]);
  }
  return result;
});

// Never index a fallback translation or a withdrawn service policy.
export async function serviceIndex(enabled: Locale[]) {
  const [languages, releases, contacts] = await Promise.all([
    serviceLanguages(prisma),
    serviceReleases(),
    prisma.footerContact.findMany({ where: { isActive: true } }),
  ]);
  const published = servicePublication(
    contacts,
    undefined,
    releases,
    'store',
    languages.filter(e => e.state === 'published'),
  );
  const pages = new Map<string, Locale[]>([
    ['support', enabled],
    ['help', enabled],
  ]);
  if (published.contacts.length) pages.set('contact', enabled);
  for (const slug of editableTopics) {
    if (slug !== 'help')
      pages.set(
        slug,
        enabled.filter(l => published.policies[l]?.[slug]?.length),
      );
  }
  return pages;
}
