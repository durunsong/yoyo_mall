import { forSale } from '@/lib/server/product-operations';
import { catalogScope, rankedRows, type CatalogView } from './catalog-prices';
import { localizeCatalog } from '@/lib/server/localize-catalog';
import 'server-only';

import { prisma } from '@/lib/prisma';
import type { CategorySummary } from '@/types/category';

function mapCategory(category: {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  image?: string | null;
  _count: { products: number };
}): CategorySummary {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description ?? null,
    image: category.image ?? null,
    productCount: category._count.products,
  };
}

async function countPrices(
  categories: { id: string; _count: { products: number } }[], view?: CatalogView,
) {
  const scope = view ? view.scope : await catalogScope();
  if (!scope) return;
  const counts = new Map(categories.map(c => [c.id, c._count]));
  for (const count of counts.values()) count.products = 0;
  const products = await rankedRows(scope, {
    categoryId: { in: [...counts.keys()] },
    ...forSale(scope.market?.countryCode),
  });
  for (const row of products) counts.get(row.categoryId)!.products++;
}

export async function getTopCategories(limit = 8, view?: CatalogView): Promise<CategorySummary[]> {
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    include: {
      _count: {
        select: { products: { where: { ...forSale() } } },
      },
    },
    orderBy: [
      {
        products: {
          _count: 'desc',
        },
      },
      { sortOrder: 'asc' },
    ],
    take: limit,
  });

  await countPrices(categories, view);
  await localizeCatalog('category', categories, prisma, view?.language);
  return categories.map(mapCategory).filter(category => category.productCount > 0);
}

export async function getActiveCategories(view?: CatalogView): Promise<CategorySummary[]> {
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    include: { _count: { select: { products: { where: { ...forSale() } } } } },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }, { id: 'asc' }],
  });
  await countPrices(categories, view);
  await localizeCatalog('category', categories, prisma, view?.language);
  const byId = new Map(categories.map(c => [c.id, c]));
  const counts = new Map<string, number>();
  for (const category of categories) {
    const visited = new Set<string>();
    let node: typeof category | undefined = category;
    while (node && !visited.has(node.id)) {
      visited.add(node.id);
      counts.set(node.id, (counts.get(node.id) ?? 0) + category._count.products);
      node = node.parentId ? byId.get(node.parentId) : undefined;
    }
  }
  return categories
    .map(c => ({ ...mapCategory(c), productCount: counts.get(c.id) ?? 0 }))
    .filter(category => category.productCount > 0);
}
