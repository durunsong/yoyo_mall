import { HomePageClient } from './home-page-client';
import { homeContent, publishedHome } from '@/lib/server/home-content';

async function loadHome() {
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
}

export default async function StorefrontHome() {
  const data = await loadHome();
  return <HomePageClient {...data} />;
}
