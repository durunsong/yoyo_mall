import type { MetadataRoute } from 'next';
import { prisma } from '@/lib/prisma';
import { productUrl, siteOrigin } from '@/lib/site-url';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  const select = { id: true, updatedAt: true };
  const [products, categories] = await Promise.all([
    prisma.product.findMany({ where: { status: 'PUBLISHED' }, select }),
    prisma.category.findMany({ where: { isActive: true }, select }),
  ]);
  return [
    ...['/', '/en-US', '/zh-CN', '/products', '/categories'].map(path => ({
      url: origin + path,
    })),
    ...products.flatMap(p =>
      (['zh-CN', 'en-US'] as const).map(locale => ({
        url: productUrl(p.id, locale),
        lastModified: p.updatedAt,
      })),
    ),
    ...categories.map(c => ({
      url: `${origin}/products?category=${encodeURIComponent(c.id)}`,
      lastModified: c.updatedAt,
    })),
  ];
}
