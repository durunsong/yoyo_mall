import 'server-only';
import { z } from 'zod';
import type { HomepageProduct } from '@/types/product';
import prisma from '@/lib/prisma';

const moduleSchema = z.object({
  type: z.string(),
  enabled: z.boolean(),
  order: z.number().optional().default(0),
  config: z.unknown(),
});
const selection = z.object({
  type: z.enum(['featured', 'manual', 'custom']),
  enabled: z.boolean().optional(),
  productIds: z.array(z.string().trim().min(1)),
  limit: z.number().int().positive().max(50).default(10),
});
export function homePlan(raw: unknown) {
  const modules = (Array.isArray(raw) ? raw : [])
    .flatMap(item => {
      const parsed = moduleSchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    })
    .sort((a, b) => a.order - b.order);
  const enabled = (type: string) =>
    !modules.some(m => m.type === type) ||
    modules.some(m => m.type === type && m.enabled);
  const sections = modules.flatMap(m => {
    if (!m.enabled || m.type !== 'product-section') return [];
    const parsed = selection.safeParse(m.config);
    return parsed.success && parsed.data.enabled !== false ? [parsed.data] : [];
  });
  return {
    sections,
    banner: enabled('banner'),
    categories: enabled('category-nav'),
  };
}

export function shelves(
  plan: ReturnType<typeof homePlan>,
  selected: HomepageProduct[],
  available: HomepageProduct[],
) {
  const products = new Map(selected.map(product => [product.id, product]));
  const featured: HomepageProduct[] = [];
  for (const section of plan.sections) {
    let count = 0;
    for (const id of section.productIds) {
      const product = products.get(id);
      if (!product) continue;
      featured.push(product);
      products.delete(id);
      if (++count === section.limit) break;
    }
  }
  const ids = new Set(featured.map(p => p.id));
  return { featured, catalog: available.filter(p => !ids.has(p.id)) };
}

export function safeHomeUrl(value?: string | null) {
  const url = value?.trim();
  if (!url || /[\\\u0000-\u001f]/.test(url)) return;
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  if (url.startsWith('https://') && URL.canParse(url)) return url;
}

export function activeHomeConfig() {
  return prisma.homeConfig.findFirst({
    where: { isActive: true },
    orderBy: { updatedAt: 'desc' },
  });
}
export function activeHomeBanners() {
  return prisma.homeBanner.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      imageUrl: true,
      linkUrl: true,
      altText: true,
      sortOrder: true,
    },
  });
}
