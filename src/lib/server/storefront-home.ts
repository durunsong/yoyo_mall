import { publicRead } from '@/lib/server/public-cache';
import 'server-only';
import { featureConfig, featureType, type Feature } from '@/lib/home-feature';
import { copyFor, translationsSchema, safeHomeUrl } from '@/lib/i18n/campaign';
import type { Locale } from '@/lib/i18n/locale';
import { campaignCopies } from './campaign';
import { z } from 'zod';
import type { HomepageProduct } from '@/types/product';
import prisma from '@/lib/prisma';

const moduleSchema = z.object({
  id: z.string().optional(),
  translations: z.unknown().optional(),
  type: z.string(),
  enabled: z.boolean(),
  order: z.number().optional().default(0),
  config: z.unknown().optional(),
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
    const parsed = moduleSchema.safeParse(item);
    if (!parsed.success) return [];
    const { translations, ...module } = parsed.data;
    const copy = translationsSchema.safeParse(translations);
    if (
      copy.success &&
      module.config &&
      !Array.isArray(module.config) &&
      typeof module.config === 'object'
    ) {
      const { title, subtitle, buttonText, description, imageUrl } = copyFor(
        copy.data,
        locale,
        fallback,
      );
      module.config = {
        ...module.config,
        ...(imageUrl && { imageUrl }),
        ...(title && { title }),
        ...(subtitle && { subtitle }),
        ...(buttonText && { buttonText }),
        ...(description && { description }),
      };
    }
    return [module];
  });
}

type Selection = z.infer<typeof selection>;
type Block = {
  id: string;
  order: number;
  enabled: true;
  implicit?: boolean;
} & (
  | { type: 'banner'; config: z.infer<typeof bannerOptions> }
  | { type: 'category-nav'; config: CategoryOptions }
  | { type: 'product-section'; config: Selection }
  | { type: z.infer<typeof featureType>; config: Feature }
);

export function homePlan(
  raw: unknown,
  locale: Locale = 'en-US',
  fallback: Locale = locale,
  reviewed?: Map<string, import('../i18n/campaign').Copy>,
) {
  const modules = localizedModules(raw, locale, fallback).sort(
    (a, b) => a.order - b.order,
  );
  for (const m of modules) {
    const copy = m.id && reviewed?.get(m.id);
    if (
      copy &&
      m.config &&
      typeof m.config === 'object' &&
      !Array.isArray(m.config)
    )
      m.config = { ...m.config, ...copy };
  }
  const blocks: Block[] = [];
  // Absent singleton modules retain the original homepage defaults. Disabled ones do not.
  for (const type of ['banner', 'category-nav']) {
    if (!modules.some(m => m.type === type)) {
      const defaults = {
        id: `default-${type}`,
        implicit: true,
        order: 0,
        enabled: true,
      } as const;
      if (type === 'banner')
        blocks.push({ ...defaults, type, config: bannerOptions.parse({}) });
      else
        blocks.push({
          ...defaults,
          type: 'category-nav',
          config: categoryOptions.parse({}),
        });
    }
  }
  for (const [index, m] of modules.entries()) {
    if (
      !m.enabled ||
      (m.config &&
        typeof m.config === 'object' &&
        'enabled' in m.config &&
        m.config.enabled === false)
    )
      continue;
    const meta = {
      id: m.id || `legacy-${index}`,
      order: m.order,
      enabled: true,
    } as const;
    const config =
      m.config && typeof m.config === 'object' && !Array.isArray(m.config)
        ? m.config
        : {};
    if (m.type === 'banner' || m.type === 'category-nav') {
      if (blocks.some(b => b.type === m.type)) continue;
      if (m.type === 'banner')
        blocks.push({
          ...meta,
          type: m.type,
          config: bannerOptions.parse(config),
        });
      else
        blocks.push({
          ...meta,
          type: m.type,
          config: categoryOptions.parse(config),
        });
    } else if (m.type === 'product-section') {
      const parsed = selection.safeParse(config);
      if (parsed.success)
        blocks.push({ ...meta, type: m.type, config: parsed.data });
    } else {
      const type = featureType.safeParse(m.type);
      const parsed = featureConfig.safeParse(config);
      if (type.success && parsed.success)
        blocks.push({ ...meta, type: type.data, config: parsed.data });
    }
  }
  const banner = blocks.find(b => b.type === 'banner')?.config;
  const category = blocks.find(b => b.type === 'category-nav')?.config;
  return {
    blocks,
    sections: blocks.flatMap(b =>
      b.type === 'product-section' ? [{ ...b.config, moduleId: b.id }] : [],
    ),
    banner: !!banner,
    categories: !!category,
    categoryOptions: category ?? categoryOptions.parse({}),
    autoplaySeconds: banner?.autoplay ? banner.interval : 0,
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

export const activeHomeConfig = publicRead(
  'active-home',
  ['home'],
  async () => {
    return prisma.homeConfig.findFirst({
      where: { isActive: true },
      orderBy: { updatedAt: 'desc' },
    });
  },
);
const readBanners = publicRead('home-banners', ['home'], async () =>
  prisma.homeBanner.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      imageUrl: true,
      linkUrl: true,
      altText: true,
      sortOrder: true,
    },
  }),
);
export async function activeHomeBanners(locale?: Locale) {
  const banners = await readBanners();
  const copies = await campaignCopies(
    banners.map(b => 'banner:' + b.id),
    locale,
  );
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
