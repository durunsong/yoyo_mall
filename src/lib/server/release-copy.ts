import type { Prisma, HomeRelease } from '@prisma/client';
import { translationsSchema } from '../i18n/campaign';

// A scheduled snapshot stays immutable. Only approved text for this exact snapshot
// is layered onto its in-memory copy, both in admin previews and in public reads.
export async function reviewedRelease<
  T extends Pick<HomeRelease, 'id' | 'modules' | 'banners'>,
>(db: Prisma.TransactionClient, release: T) {
  const changes = await db.translationDecision
    .findMany({
      where: {
        OR: [
          { resource: { startsWith: `release:${release.id}:` } },
          { resource: { startsWith: `hero:${release.id}:` } },
        ],
        action: { in: ['publish', 'restore'] },
      },
      select: {
        key: true,
        resource: true,
        field: true,
        locale: true,
        text: true,
      },
      orderBy: { id: 'desc' },
      distinct: ['key'],
    })
    .catch((e: unknown) => {
      if (e instanceof Error && 'code' in e && e.code === 'P2021') return [];
      throw e;
    });
  if (!changes.length) return release;
  const result = structuredClone(release);
  for (const c of changes) {
    const hero = c.resource.startsWith('hero:');
    const rows = hero ? result.banners : result.modules;
    if (!Array.isArray(rows)) continue;
    const target = rows.find(
      v =>
        v &&
        typeof v === 'object' &&
        !Array.isArray(v) &&
        `${hero ? 'hero' : 'release'}:${result.id}:${v.id}` === c.resource,
    );
    if (
      !target ||
      typeof target !== 'object' ||
      Array.isArray(target) ||
      !['zh-CN', 'en-US'].includes(c.locale)
    )
      continue;
    const locale = c.locale === 'en-US' ? 'en-US' : 'zh-CN';
    const translations = translationsSchema.parse(target.translations ?? {});
    target.translations = {
      ...translations,
      [locale]: { ...translations[locale], [c.field]: c.text },
    };
  }
  return result;
}
