import { MarketOffers } from '@/app/deals/market-offers';
import { categoryCovers } from '@/components/home/category-covers';
import { cache } from 'react';
import { siteLanguages } from '@/lib/server/public-index';
import { languageLinks } from '@/lib/site-url';
import { storefrontLocale } from '@/lib/server/storefront-locale';
import { storedMarket } from '@/lib/server/shopping-preferences';
import { HomePageClient } from './home-page-client';
import { homeContent, publishedHome } from '@/lib/server/home-content';

const loadHome = cache(async () => {
  try {
    const home = await publishedHome();
    return await homeContent(home.config?.modules, home);
  } catch {
    return {
      failed: true,
      blocks: [],
      sections: [],
      catalog: [],
      categories: [],
    };
  }
});
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, unknown>>;
}) {
  const [locale, enabled, home, market] = await Promise.all([
    storefrontLocale(),
    siteLanguages(),
    loadHome(),
    storedMarket(),
  ]);
  const languages = languageLinks(enabled, l => `/${l}`);
  const hidden =
    !!market ||
    ('failed' in home && home.failed) ||
    Object.keys(await searchParams).length > 0;
  return {
    alternates: { canonical: languages[locale], languages },
    robots: { index: !hidden, follow: !hidden },
  };
}

export default async function StorefrontHome() {
  const data = await loadHome();
  const [categories, offer] = await Promise.all([
    categoryCovers(data.categories).catch(() => data.categories),
    'failed' in data
      ? null
      : storefrontLocale()
          .then(locale => MarketOffers({ locale, compact: true }))
          .catch(() => null),
  ]);
  return (
    <HomePageClient
      {...data}
      categories={categories}
      storefront
      offer={offer}
    />
  );
}
