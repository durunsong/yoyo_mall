import 'server-only';
export * from './service-approval';

// A rate change must not silently resurrect the bundled shipping promise.
export async function invalidateShipping(
  db: import('@prisma/client').Prisma.TransactionClient,
) {
  for (const locale of ['en-US', 'zh-CN']) {
    const key = { scope: 'store', locale, slug: 'shipping' };
    await db.serviceRelease.upsert({
      where: { scope_locale_slug: key },
      create: { ...key, publishedVersion: 0 },
      update: { publishedVersion: 0, revision: { increment: 1 } },
    });
  }
}
