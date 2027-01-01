import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { audit } from '@/lib/server/admin-audit';
import { tracked } from '@/lib/server/audit-route';
import { marketOptions } from '@/lib/server/sales-market';
import { invalidateShipping } from '@/lib/server/store-service';
import { isCheckoutAmount } from '@/lib/payments/stripe-transition';

const key = z.string().trim().min(1).max(100);
const amount = z.string().regex(/^\d{1,8}(\.\d{1,2})?$/);
const days = z.number().int().positive().max(365);
const lane = z
  .object({
    id: key.optional(),
    code: key,
    name: key,
    marketId: key,
    feeCurrency: z.string().regex(/^[A-Z]{3}$/),
    laneRevision: z.number().int().nonnegative(),
    carrierCodes: z
      .array(key.regex(/^[\w.-]+$/))
      .min(1)
      .max(16),
    deliveryMinDays: days,
    deliveryMaxDays: days,
    baseFee: amount,
    perKgFee: amount,
    fuelSurcharge: amount,
    freeShippingThreshold: amount.nullable(),
    maxWeight: amount.nullable(),
    postalRequired: z.boolean(),
    enabled: z.boolean(),
    restrictedCategories: z.array(key).max(200),
  })
  .strict()
  .refine(
    d =>
      d.deliveryMinDays <= d.deliveryMaxDays &&
      (d.maxWeight === null || Number(d.maxWeight) > 0) &&
      [d.baseFee, d.perKgFee, d.fuelSurcharge, d.freeShippingThreshold].every(
        v => isCheckoutAmount(Number(v), d.feeCurrency),
      ),
  );
function failure(e: unknown) {
  if (
    e instanceof Prisma.PrismaClientKnownRequestError &&
    ['P2002', 'P2025', 'P2034'].includes(e.code)
  )
    return Response.json(
      { error: '版本冲突或代码重复，请刷新' },
      { status: 409 },
    );
  if (e instanceof Error && 'status' in e && typeof e.status === 'number')
    return Response.json({ error: e.message }, { status: e.status });
  return Response.json({ error: '暂时无法访问配送配置' }, { status: 503 });
}
export async function GET() {
  try {
    await requireAdmin();
    const [markets, categories, products] = await Promise.all([
      prisma.marketConfig.findMany({
        include: { shippingZones: true },
        orderBy: { countryCode: 'asc' },
      }),
      prisma.category.findMany({ select: { id: true, name: true } }),
      prisma.product.findMany({
        where: { status: 'PUBLISHED' },
        select: {
          id: true,
          sku: true,
          variants: {
            where: { isActive: true },
            select: { id: true, sku: true },
          },
        },
      }),
    ]);
    return Response.json({
      markets: markets.map(m => ({
        id: m.id,
        country: m.countryCode,
        currencies: marketOptions(m).currencies,
        lanes: m.shippingZones,
      })),
      categories,
      products,
    });
  } catch (e) {
    return failure(e);
  }
}
export const PUT = tracked(async (request: Request) => {
  try {
    const { user } = await requireAdmin();
    const parsed = lane.safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      return Response.json(
        { error: '请核对金额精度、承运代码、重量和时效' },
        { status: 400 },
      );
    const { id, laneRevision, ...data } = parsed.data;
    return await prisma.$transaction(
      async db => {
        const market = await db.marketConfig.findUnique({
          where: { id: data.marketId },
        });
        if (
          !market ||
          !marketOptions(market).currencies.includes(data.feeCurrency) ||
          (!id && laneRevision !== 0) ||
          (await db.category.count({
            where: { id: { in: data.restrictedCategories } },
          })) !== data.restrictedCategories.length
        )
          return Response.json(
            { error: '市场、币种或品类无效' },
            { status: 400 },
          );
        const saved = id
          ? await db.shippingZone.update({
              where: {
                id,
                code: data.code,
                marketId: data.marketId,
                laneRevision,
              },
              data: { ...data, laneRevision: { increment: 1 } },
            })
          : await db.shippingZone.create({
              data: { ...data, laneRevision: 1 },
            });
        await db.marketConfig.update({
          where: { id: data.marketId },
          data: { salesRevision: { increment: 1 } },
        });
        await invalidateShipping(db);
        await audit(db, user.id, 'shipping.save', saved.id, saved.laneRevision);
        return Response.json({ id: saved.id });
      },
      { isolationLevel: 'Serializable' },
    );
  } catch (e) {
    return failure(e);
  }
}, 'services');
