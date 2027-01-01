import { publicRead } from '@/lib/server/public-cache';
import { projectPrompts } from './prompt-copy';
import { identifyPrompts } from './prompt-identity';
import { catalogScope, rankedRows } from './catalog-prices';
import { forSale } from '@/lib/server/product-operations';
import 'server-only';
import { cache } from 'react';
import { prisma } from '@/lib/prisma';
import {
  storedPromptSchema,
  emptyPrompts,
  type PromptConfig,
} from '@/lib/products/prompts';
import { storefrontFields } from './storefront-fields';

export async function readPrompts() {
  const row = await prisma.searchPromptConfig.findUnique({
    where: { id: 'global' },
  });
  return row
    ? {
        revision: row.revision,
        config: identifyPrompts(storedPromptSchema.parse(row.config)),
      }
    : { revision: 0, config: emptyPrompts };
}
// Only the authorized editor requests the complete target picker. Storefront requests check the configured IDs.
export async function targets(config?: PromptConfig) {
  const ids = (kind: 'product' | 'category') =>
    config?.items.filter(i => i.enabled && i.kind === kind).map(i => i.target);
  const [product, category] = await Promise.all([
    prisma.product.findMany({
      where: {
        ...(config
          ? forSale((await catalogScope())?.market?.countryCode)
          : { status: 'PUBLISHED' as const }),
        category: { isActive: true },
        id: { in: ids('product') },
      },
      select: { id: true, name: true, sku: true },
      orderBy: { name: 'asc' },
    }),
    prisma.category.findMany({
      where: { isActive: true, id: { in: ids('category') } },
      select: { id: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    }),
  ]);
  return { product, category };
}
export async function visiblePrompts(config: PromptConfig) {
  if (!config.items.some(i => i.enabled && i.kind !== 'keyword')) return config;
  const available = await targets(config);
  const scope = await catalogScope();
  if (scope) {
    const allowed = await rankedRows(scope, {
      ...forSale(scope.market?.countryCode),
      id: { in: available.product.map(p => p.id) },
    });
    available.product = available.product.filter(p =>
      allowed.some(r => r.id === p.id),
    );
    available.category = available.category.filter(
      c =>
        scope.market?.salesEnabled &&
        ![c.id, c.name, c.slug].some(v =>
          scope.market?.restrictedCategories.includes(v),
        ),
    );
  }
  return {
    ...config,
    items: config.items.filter(
      i =>
        i.kind === 'keyword' ||
        available[i.kind].some(row => row.id === i.target),
    ),
  };
}
const projectedPrompts = publicRead(
  'search-prompts',
  ['search', 'translations', 'settings'],
  async () => {
    const schema = await storefrontFields();
    if (!schema.searchPrompts) return emptyPrompts;
    const config = (await readPrompts()).config;
    return schema.settings.languageDirectory &&
      schema.catalogTranslations &&
      (config.items.length || config.zh || config.en)
      ? projectPrompts(prisma, config)
      : config;
  },
);

export const storefrontPrompts = cache(async () =>
  visiblePrompts(await projectedPrompts()),
);
