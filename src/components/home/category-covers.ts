import { prisma } from '@/lib/prisma';
import {
  catalogScope,
  priceFields,
  projectRows,
} from '@/lib/server/catalog-prices';
import { forSale } from '@/lib/server/product-operations';
import { availableProducts } from '@/lib/server/products';
import type { CategorySummary } from '@/types/category';

export async function categoryCovers(categories: CategorySummary[]) {
  const missing = categories.filter(c => !c.image).map(c => c.id);
  if (!missing.length) return categories;
  const scope = await catalogScope();
  const rows = await prisma.category.findMany({
    where: { id: { in: missing }, isActive: true },
    select: {
      products: {
        where: {
          ...forSale(scope?.market?.countryCode),
          ...availableProducts(),
          images: { some: {} },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: scope ? 3 : 1,
        select: {
          ...priceFields,
          images: {
            take: 1,
            orderBy: { sortOrder: 'asc' },
            select: { url: true },
          },
        },
      },
    },
  });
  const candidates = await projectRows(
    rows.flatMap(row => row.products),
    scope,
  );
  const covers = new Map<string, string>();
  for (const row of candidates) {
    if (scope && !row.marketStock) continue;
    if (row.images[0] && !covers.has(row.categoryId))
      covers.set(row.categoryId, row.images[0].url);
  }
  return categories.map(c => ({
    ...c,
    image: c.image || covers.get(c.id) || null,
  }));
}
