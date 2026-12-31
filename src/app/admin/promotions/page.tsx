import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { campaign } from '@/lib/promotion';
import { marketOptions, eligibleCurrency } from '@/lib/server/sales-market';
import { PromotionEditor } from './promotion-editor';
export default async function Promotions() {
  await requireAdmin();
  const [coupons, markets, products] = await Promise.all([
    prisma.coupon.findMany({
      where: { promotion: { not: Prisma.DbNull } },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.marketConfig.findMany({ include: { shippingZones: true } }),
    prisma.product.findMany({
      select: { id: true, name: true, sku: true },
      orderBy: { sku: 'asc' },
    }),
  ]);
  const records = coupons.map(
    ({
      code,
      marketId,
      currency,
      type,
      value,
      minimumAmount,
      usageLimit,
      isActive,
      startsAt,
      expiresAt,
      promotion,
      updatedAt,
    }) =>
      campaign.parse({
        code,
        marketId,
        currency,
        type,
        value: Number(value),
        minimumAmount: Number(minimumAmount),
        usageLimit,
        isActive,
        startsAt: startsAt?.toISOString(),
        expiresAt: expiresAt?.toISOString(),
        promotion,
        updatedAt: updatedAt.toISOString(),
      }),
  );
  const options = markets.flatMap(m =>
    marketOptions(m).currencies.map(c => ({
      key: `${m.id}:${c}`,
      label: `${m.countryCode} · ${c}${eligibleCurrency(m, c) ? '' : '（不可用）'}`,
    })),
  );
  return (
    <PromotionEditor
      ids={Object.fromEntries(coupons.map(c => [c.code, c.id]))}
      records={records}
      options={options}
      products={products}
    />
  );
}
