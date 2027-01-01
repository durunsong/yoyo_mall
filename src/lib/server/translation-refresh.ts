import { invalidatePublic } from '@/lib/server/public-cache';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';

// Search and coverage read the committed rows directly. Never replay a publication
// to repair cache invalidation. Revalidating the same path twice is harmless.
export async function flushReleases(ids?: string[]) {
  const pending = await prisma.translationRefresh.findMany({
    where: { id: ids ? { in: ids } : undefined, flushedAt: null },
    take: 30,
    orderBy: { createdAt: 'asc' },
  });
  if (!pending.length) return 0;
  try {
    if (
      !invalidatePublic(
        'translations',
        'settings',
        'catalog',
        'services',
        'search',
        'home',
      )
    )
      return pending.length;
    for (const locale of new Set(pending.map(p => p.locale)))
      revalidatePath('/' + locale, 'layout');
    revalidatePath('/', 'layout');
    await prisma.translationRefresh.updateMany({
      where: { id: { in: pending.map(p => p.id) }, flushedAt: null },
      data: { flushedAt: new Date() },
    });
    return 0;
  } catch {
    return pending.length;
  }
}
