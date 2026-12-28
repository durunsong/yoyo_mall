import 'server-only';
import { prisma } from '@/lib/prisma';
import { normalizeProductDetailConfig } from '@/lib/config/product-detail';

export const published = { isPublished: true };
export async function acceptsReviews() {
  const settings = await prisma.systemSettings.findUnique({
    where: { id: 'global' },
    select: { productDetailConfig: true },
  });
  return normalizeProductDetailConfig(settings?.productDetailConfig).reviews
    .enabled;
}

// One bounded aggregate per shelf; pagination and star filters apply only to bodies.
export async function reviewStats(ids: string[]) {
  const stats = new Map(
    ids.map(id => [
      id,
      {
        totalReviews: 0,
        averageRating: 0,
        ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<
          number,
          number
        >,
      },
    ]),
  );
  if (!ids.length) return stats;
  const rows = await prisma.review.groupBy({
    by: ['productId', 'rating'],
    where: { ...published, productId: { in: ids } },
    _count: { _all: true },
  });
  for (const row of rows) {
    const item = stats.get(row.productId)!;
    item.totalReviews += row._count._all;
    item.ratingDistribution[row.rating] = row._count._all;
    item.averageRating += row.rating * row._count._all;
  }
  for (const item of stats.values())
    if (item.totalReviews)
      item.averageRating = Number(
        (item.averageRating / item.totalReviews).toFixed(1),
      );
  return stats;
}
