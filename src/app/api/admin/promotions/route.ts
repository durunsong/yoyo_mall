import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { audit } from '@/lib/server/admin-audit';
import { tracked } from '@/lib/server/audit-route';
import { campaign } from '@/lib/promotion';
import { CouponError, evaluateCoupon, heldCount } from '@/lib/coupon';
import { eligibleCurrency } from '@/lib/server/sales-market';
import { forSale } from '@/lib/server/product-operations';
import { priceFields, project } from '@/lib/server/catalog-prices';
import { priceBooks } from '@/lib/server/market-prices';
import { createConverter } from '@/lib/server/rate-policy';
const error = (message: string, status = 400) =>
  Response.json({ error: message }, { status });
const conflict = () => error('券码已存在或版本已变更，请刷新后核对。', 409);
async function handle(request: Request) {
  try {
    const { user } = await requireAdmin();
    const parsed = campaign.safeParse(await request.json());
    if (!parsed.success)
      return error('请检查双语文案、商品、UTC 时间、折扣和币种精度。');
    const { updatedAt, ...input } = parsed.data;
    const { code, currency, marketId, promotion } = input;
    const data = {
      ...input,
      startsAt: new Date(input.startsAt),
      expiresAt: new Date(input.expiresAt),
      name: promotion['zh-CN'].title,
      description: promotion['zh-CN'].description,
    };
    return await prisma.$transaction(
      async db => {
        const existing = await db.coupon.findUnique({
          where: { code },
          include: heldCount,
        });
        if (
          existing
            ? !existing.promotion ||
              updatedAt !== existing.updatedAt.toISOString()
            : updatedAt !== null
        )
          return conflict();
        const held = existing?._count.redemptions ?? 0,
          used = existing?.usageCount ?? 0;
        if (input.usageLimit < held + used)
          return error('名额不能少于已使用和已占用数量。');
        if (input.isActive || request.method === 'POST') {
          const market = await db.marketConfig.findUnique({
            where: { id: marketId },
            include: { shippingZones: true },
          });
          if (!market || !eligibleCurrency(market, currency))
            return error('市场或币种不可用。');
          const products = await db.product.findMany({
            where: {
              id: { in: promotion.products },
              ...forSale(market.countryCode),
            },
            select: priceFields,
          });
          const convert = createConverter(db);
          const { books } = await priceBooks(
            db,
            market,
            currency,
            products,
            convert,
          );
          if (
            products.length !== promotion.products.length ||
            products.some(
              p =>
                !project(p, { market, currency, convert }, books.get(p.id))
                  .marketStock,
            )
          )
            return error('目标商品未发布、限售或无可用报价。');
          if (request.method === 'POST') {
            // Simulate the exact threshold for one target. Never reserve capacity on a preview.
            const subtotal = data.minimumAmount || 1;
            const sample = {
              ...data,
              id: 'preview',
              createdAt: new Date(),
              updatedAt: new Date(),
              value: new Prisma.Decimal(data.value),
              minimumAmount: new Prisma.Decimal(data.minimumAmount),
              usageCount: used,
              _count: { redemptions: held },
            };
            const { discountAmount } = evaluateCoupon(sample, {
              code,
              currency,
              market,
              originalCurrency: false,
              subtotal,
              shippingAmount: 0,
              lines: [
                { productId: promotion.products[0], lineTotal: subtotal },
              ],
            });
            return Response.json({
              subtotal,
              discountAmount,
              remaining: data.usageLimit - held - used,
            });
          }
        }
        const saved = existing
          ? await db.coupon.update({
              where: { id: existing.id, updatedAt: existing.updatedAt },
              data,
            })
          : await db.coupon.create({ data });
        await audit(
          db,
          user.id,
          'promotions',
          saved.id,
          saved.updatedAt.toISOString(),
        );
        return Response.json({ updatedAt: saved.updatedAt });
      },
      { isolationLevel: 'Serializable' },
    );
  } catch (e) {
    if (e instanceof CouponError) return error(e.message);
    if (e instanceof SyntaxError) return error('请求格式错误');
    if (
      e instanceof Error &&
      'status' in e &&
      (e.status === 401 || e.status === 403)
    )
      return error('无管理权限', e.status);
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      ['P2002', 'P2025', 'P2034'].includes(e.code)
    )
      return conflict();
    return error('活动暂不可用，请刷新后核对。', 503);
  }
}
export const POST = handle;
export const PUT = tracked(handle);
