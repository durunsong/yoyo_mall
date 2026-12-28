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
    const [config, banners, categories] = await Promise.all([
      activeHomeConfig(),
      activeHomeBanners(),
      getTopCategories(8),
    ]);
    const plan = homePlan(config?.modules);
    const ids = [
      ...new Set(plan.sections.flatMap(section => section.productIds)),
    ];
    const [selected, available] = await Promise.all([
      ids.length ? getHomepageProducts(ids.length, ids) : [],
      getHomepageProducts(10),
    ]);
    const banner = plan.banner
      ? banners.find(row => safeHomeUrl(row.imageUrl))
      : undefined;
    const hero = banner
      ? {
          image: safeHomeUrl(banner.imageUrl),
          title: banner.altText?.trim(),
          href: safeHomeUrl(banner.linkUrl),
        }
      : undefined;
    return {
      ...shelves(plan, selected, available),
      hero,
      categories: plan.categories ? categories : [],
    };
  } catch {
    return { failed: true, featured: [], catalog: [], categories: [] };
  }
}

export default async function StorefrontHome() {
  const data = await loadHome();
  return <HomePageClient {...data} />;
}
