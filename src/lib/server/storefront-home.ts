import 'server-only';
import { copyFor, translationsSchema, safeHomeUrl } from '@/lib/i18n/campaign';
import type { Locale } from '@/lib/i18n/locale';
import { campaignCopies } from './campaign';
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
  title: z.string().trim().catch(''),
  buttonText: z.string().trim().optional(),
  subtitle: z.string().trim().catch(''),
  layout: z.enum(['grid', 'carousel', 'slider', 'list']).catch('grid'),
  columns: z.number().int().min(2).max(6).catch(4),
  showPrice: z.boolean().catch(true),
  showRating: z.boolean().catch(true),
  showDiscount: z.boolean().catch(true),
  type: z.enum(['featured', 'manual', 'custom']),
  enabled: z.boolean().optional(),
  productIds: z.array(z.string().trim().min(1)),
  limit: z.number().int().positive().max(50).default(10),
});
const bannerOptions = z.object({
  autoplay: z.boolean().catch(false),
  interval: z.number().int().min(3).max(10).catch(5),
});
const categoryOptions = z.object({
  title: z.string().trim().catch(''),
  displayType: z.enum(['grid', 'carousel', 'list']).catch('grid'),
  showIcon: z.boolean().catch(true),
  limit: z.number().int().min(4).max(20).catch(8),
});
export type CategoryOptions = z.infer<typeof categoryOptions>;

// Retain disabled modules while planning: absence means the legacy section is enabled.
function localizedModules(raw: unknown, locale: Locale, fallback: Locale) {
  return (Array.isArray(raw) ? raw : []).flatMap(item => {
    const parsed = moduleSchema.passthrough().safeParse(item);
    if (!parsed.success) return [];
    const { translations, ...module } = parsed.data;
    const copy = translationsSchema.safeParse(translations);
    if (
      copy.success &&
      module.config &&
      !Array.isArray(module.config) &&
      typeof module.config === 'object'
    ) {
      const { title, subtitle, buttonText, description } = copyFor(
        copy.data,
        locale,
        fallback,
      );
      module.config = {
        ...module.config,
        ...(title && { title }),
        ...(subtitle && { subtitle }),
        ...(buttonText && { buttonText }),
        ...(description && { description }),
      };
    }
    return [module];
  });
}

export function publishedModules(
  raw: unknown,
  locale: Locale,
  fallback: Locale,
) {
  return localizedModules(raw, locale, fallback).filter(
    m =>
      m.enabled &&
      !(
        m.config &&
        typeof m.config === 'object' &&
        'enabled' in m.config &&
        m.config.enabled === false
      ),
  );
}

export function homePlan(
  raw: unknown,
  locale: Locale = 'en-US',
  fallback: Locale = locale,
) {
  const modules = localizedModules(raw, locale, fallback).sort(
    (a, b) => a.order - b.order,
  );
  const enabled = (type: string) =>
    !modules.some(m => m.type === type) ||
    modules.some(m => m.type === type && m.enabled);
  const settings = (type: string) => {
    const config = modules.find(m => m.enabled && m.type === type)?.config;
    // Older configurations contain arrays of sample entries, not display options.
    return config && typeof config === 'object' && !Array.isArray(config)
      ? config
      : {};
  };
  const banner = bannerOptions.parse(settings('banner'));
  const sections = modules.flatMap(m => {
    if (!m.enabled || m.type !== 'product-section') return [];
    const parsed = selection.safeParse(m.config);
    return parsed.success && parsed.data.enabled !== false ? [parsed.data] : [];
  });
  return {
    sections,
    banner: enabled('banner'),
    categories: enabled('category-nav'),
    categoryOptions: categoryOptions.parse(settings('category-nav')),
    autoplaySeconds: banner.autoplay ? banner.interval : 0,
  };
}

export function shelves(
  plan: ReturnType<typeof homePlan>,
  selected: HomepageProduct[],
  available: HomepageProduct[],
) {
  const products = new Map(selected.map(product => [product.id, product]));
  const sections = plan.sections.flatMap(
    ({ productIds, limit, ...options }) => {
      const items: HomepageProduct[] = [];
      for (const id of productIds) {
        const product = products.get(id);
        if (!product) continue;
        items.push(product);
        products.delete(id);
        if (items.length === limit) break;
      }
      return items.length ? [{ ...options, products: items }] : [];
    },
  );
  const featured = sections.flatMap(section => section.products);
  const ids = new Set(featured.map(p => p.id));
  return { sections, featured, catalog: available.filter(p => !ids.has(p.id)) };
}

export type HomeShelf = ReturnType<typeof shelves>['sections'][number];

export { safeHomeUrl } from '@/lib/i18n/campaign';

export function activeHomeConfig() {
  return prisma.homeConfig.findFirst({
    where: { isActive: true },
    orderBy: { updatedAt: 'desc' },
  });
}
export async function activeHomeBanners() {
  const banners = await prisma.homeBanner.findMany({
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
  const copies = await campaignCopies(banners.map(b => 'banner:' + b.id));
  return banners.flatMap(b => {
    const copy = copies.get('banner:' + b.id);
    const imageUrl = copy?.imageUrl || safeHomeUrl(b.imageUrl);
    return imageUrl
      ? [
          {
            ...b,
            imageUrl,
            linkUrl: safeHomeUrl(b.linkUrl) ?? null,
            altText: copy?.altText || b.altText,
            buttonText: copy?.buttonText,
          },
        ]
      : [];
  });
}
