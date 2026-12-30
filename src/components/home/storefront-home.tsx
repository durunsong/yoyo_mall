import { HomePageClient } from './home-page-client';
import { activeHomeConfig } from '@/lib/server/storefront-home';
import { homeContent } from '@/lib/server/home-content';

async function loadHome() {
  try {
    return await homeContent((await activeHomeConfig())?.modules);
  } catch {
    return {
      failed: true,
      blocks: [],
      sections: [],
      catalog: [],
      categories: [],
    };
  }
}

export default async function StorefrontHome() {
  const data = await loadHome();
  return <HomePageClient {...data} />;
}
