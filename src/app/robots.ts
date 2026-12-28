import type { MetadataRoute } from 'next';
import { siteOrigin } from '@/lib/site-url';

export const dynamic = 'force-dynamic';
export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        '/admin',
        '/account',
        '/checkout',
        '/cart',
        '/payment',
        '/orders',
        '/wishlist',
      ],
    },
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
