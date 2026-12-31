import { pricingMarket } from '@/lib/server/market-draft';
import { tracked } from '@/lib/server/audit-route';
import { audit } from '@/lib/server/admin-audit';
import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { eligibleCurrency, marketOptions } from '@/lib/server/sales-market';
import { priceBooks, priceEdit, units } from '@/lib/server/market-prices';

const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
function failure(e: unknown) {
  if (e instanceof Error && 'status' in e && typeof e.status === 'number')
    return fail(e.message, e.status);
  if (
    e instanceof Prisma.PrismaClientKnownRequestError &&
    ['P2002', 'P2034', 'P2025'].includes(e.code)
  )
    return fail('CONFLICT', 409);
  return fail('UNAVAILABLE', 503);
}
const item = { id: true, sku: true, price: true, comparePrice: true } as const;
function productFor(db: Prisma.TransactionClient, id: string) {
  return db.product.findUnique({
    where: { id },
    select: {
      ...item,
      currency: true,
      categoryId: true,
      category: { select: { slug: true, name: true } },
      variants: {
        where: { isActive: true },
        select: item,
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      },
    },
  });
}
export async function GET(request: Request) {
  try {
    await requireAdmin();
    const params = new URL(request.url).searchParams;
    const rows = (
      await prisma.marketConfig.findMany({
        include: { shippingZones: true },
        orderBy: { countryCode: 'asc' },
      })
    ).map(pricingMarket);
    const markets = rows
      .map(m => ({
        id: m.id,
        name: m.countryName,
        currencies: marketOptions(m).currencies.filter(c =>
          eligibleCurrency(m, c),
        ),
      }))
      .filter(m => m.currencies.length);
    const market = rows.find(m => m.id === params.get('marketId'));
    if (!market) return Response.json({ markets });
    const currency = params.get('currency') ?? marketOptions(market).preferred;
    if (!eligibleCurrency(market, currency)) return fail('INVALID_MARKET');
    const p = await productFor(prisma, params.get('productId') ?? '');
    if (!p) return fail('NOT_FOUND', 404);
    const { books, byUnit } = await priceBooks(prisma, market, currency, [p]);
    return Response.json({
      markets,
      marketId: market.id,
      currency,
      units: units(p).map(({ item, unit }) => {
        const rule = byUnit.get(unit);
        return {
          unit,
          sku: item.sku,
          original: `${p.currency} ${item.price.toFixed()}`,
          quote: books.get(p.id)?.[unit],
          enabled: rule?.enabled ?? true,
          revision: rule?.revision ?? 0,
          price: rule?.price?.toFixed() ?? '',
          comparePrice: rule?.comparePrice?.toFixed() ?? '',
        };
      }),
    });
  } catch (e) {
    return failure(e);
  }
}
async function handlePUT(request: Request) {
  try {
    const { user } = await requireAdmin();
    const parsed = priceEdit.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail('INVALID_INPUT');
    const {
      marketId,
      currency,
      unit,
      productId,
      revision,
      price,
      comparePrice,
      enabled,
    } = parsed.data;
    return await prisma.$transaction(
      async db => {
        const market = await db.marketConfig.findUnique({
          where: { id: marketId },
          include: { shippingZones: true },
        });
        if (!market || !eligibleCurrency(pricingMarket(market), currency))
          return fail('INVALID_MARKET');
        const p = await productFor(db, productId);
        if (!p || !units(p).some(v => v.unit === unit))
          return fail('INVALID_UNIT');
        const key = { marketId, currency, unit };
        const data = {
          price,
          comparePrice,
          enabled,
          revision: revision + 1,
          operator: user.id,
        };
        const previous = await db.marketPrice.findUnique({
          where: { marketId_currency_unit: key },
        });
        if ((previous?.revision ?? 0) !== revision) {
          const replay = await db.marketPrice.findFirst({
            where: { ...key, ...data },
          });
          if (!replay) return fail('CONFLICT', 409);
        } else if (previous) {
          await db.marketPrice.update({
            where: { marketId_currency_unit: key, revision },
            data,
          });
        } else await db.marketPrice.create({ data: { ...key, ...data } });
        if ((previous?.revision ?? 0) === revision)
          await audit(
            db,
            user.id,
            'market-prices',
            productId,
            `${market.id}:${currency}:${unit}:${data.revision}`,
          );
        return Response.json({ revision: data.revision });
      },
      { isolationLevel: 'Serializable' },
    );
  } catch (e) {
    return failure(e);
  }
}
export const PUT = tracked(handlePUT);
