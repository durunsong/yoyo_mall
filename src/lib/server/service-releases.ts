import 'server-only';
import prisma from '@/lib/prisma';

// Until the market selector is wired, requests belong to the original store only.
// Never take the publication scope from an unverified request header or locale.
export const storeScope = 'store';
export async function serviceReleases(scope = storeScope) {
  return prisma.serviceRelease
    .findMany({ where: { scope } })
    .catch((error: unknown) => {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2021'
      )
        return [];
      throw error;
    });
}
