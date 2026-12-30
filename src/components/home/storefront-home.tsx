import { campaignLanguages } from '@/lib/server/campaign';
import { HomePageClient } from './home-page-client';
import { getHomepageProducts } from '@/lib/server/products';
import { getTopCategories } from '@/lib/server/categories';
import {
  activeHomeBanners,
  activeHomeConfig,
  homePlan,
  safeHomeUrl,
  shelves,
} from '@/lib/server/storefront-home';

async function loadHome() {
  try {
    const [config, banners] = await Promise.all([
      activeHomeConfig(),
      activeHomeBanners(),
    ]);
    const { locale, fallback } = await campaignLanguages();
    const plan = homePlan(config?.modules,locale,fallback);
    const ids = [
      ...new Set(plan.sections.flatMap(section => section.productIds)),
    ];
    const [categories, selected, available] = await Promise.all([
      plan.categories ? getTopCategories(plan.categoryOptions.limit) : [],
      ids.length ? getHomepageProducts(ids.length, ids) : [],
      getHomepageProducts(10),
    ]);
    const heroes = plan.banner
      ? banners.flatMap(banner => {
          const image = safeHomeUrl(banner.imageUrl);
          return image
            ? [
                {
                  image,
                  title: banner.altText?.trim(),
                  buttonText: banner.buttonText,
                  href: safeHomeUrl(banner.linkUrl),
                },
              ]
            : [];
        })
      : [];
    const { sections, catalog } = shelves(plan, selected, available);
    return {
      sections,
      catalog,
      heroes,
      categories,
      categoryOptions: plan.categoryOptions,
      autoplaySeconds: plan.autoplaySeconds,
    };
  } catch {
    return { failed: true, sections: [], catalog: [], categories: [] };
  }
}

export default async function StorefrontHome() {
  const data = await loadHome();
  return <HomePageClient {...data} />;
}
