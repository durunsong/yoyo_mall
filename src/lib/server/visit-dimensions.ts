import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
// An offer click is a visit dimension, not proof of redemption or marketing attribution.
export async function liveOffer(
  code: string | undefined,
  market: string,
  currency?: string,
) {
  if (!code || !currency || market === 'GLOBAL') return null;
  const now = new Date();
  const offer = await prisma.coupon.findFirst({
    where: {
      code,
      currency,
      marketId:
        (
          await prisma.marketConfig.findUnique({
            where: { countryCode: market },
            select: { id: true },
          })
        )?.id ?? '',
      promotion: { not: Prisma.DbNull },
      isActive: true,
      startsAt: { lte: now },
      expiresAt: { gt: now },
    },
    select: { code: true },
  });
  return offer?.code ?? null;
}
