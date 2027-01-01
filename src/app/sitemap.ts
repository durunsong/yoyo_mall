import type { MetadataRoute } from 'next';
import { prisma } from '@/lib/prisma';
import { languageLinks } from '@/lib/site-url';
import { catalogPath, type Locale } from '@/lib/i18n/locale';
import { forSale } from '@/lib/server/product-operations';
import {
  articleLanguages,
  catalogLanguages,
  siteLanguages,
  serviceIndex,
} from '@/lib/server/public-index';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const select = { id: true, slug: true, name: true };
  const [products, categories, articles, enabled] = await Promise.all([
    prisma.product.findMany({
      where: { ...forSale(), category: { isActive: true } },
      select,
      orderBy: { id: 'asc' },
    }),
    prisma.category.findMany({
      where: { isActive: true },
      select,
      orderBy: { id: 'asc' },
    }),
    articleLanguages(),
    siteLanguages(),
  ]);
  const languagesFor = await catalogLanguages([
    ...products.map(p => 'product:' + p.id),
    ...categories.map(c => 'category:' + c.id),
  ]);
  const result: MetadataRoute.Sitemap = [];
  function include(locales: Locale[], path: (locale: Locale) => string) {
    const languages = languageLinks(locales, path);
    for (const url of Object.values(languages))
      result.push({ url, alternates: { languages } });
  }
  include(enabled, l => `/${l}`);
  include(enabled, l => `/${l}/deals`);
  for (const [slug, locales] of await serviceIndex(enabled))
    include(locales, l => `/${l}/${slug}`);
  include(enabled, l => catalogPath(l, 'products'));
  include(enabled, l => catalogPath(l, 'categories'));
  for (const row of products)
    include(languagesFor('product:' + row.id, row.name), l =>
      catalogPath(l, 'products', row),
    );
  for (const row of categories)
    include(languagesFor('category:' + row.id, row.name), l =>
      catalogPath(l, 'categories', row),
    );
  for (const [slug, locales] of articles)
    include(locales, l => `/${l}/pages/${encodeURIComponent(slug)}`);
  return result;
}
