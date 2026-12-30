/**
 * 优惠券校验与折扣计算工具
 * 供多个 API/前端调用，保证逻辑一致
 */

import { promotion } from './promotion';
import prisma from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import { priceComponent } from '@/lib/pricing';

export type CouponErrorCode =
  | 'COUPON_SCOPE'
  | 'COUPON_PAUSED'
  | 'INVALID_COUPON'
  | 'COUPON_LIMIT_REACHED'
  | 'COUPON_MIN_AMOUNT';

export class CouponError extends Error {
  constructor(
    public code: CouponErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'CouponError';
  }
}

interface CouponValidationOptions {
  lines?: { productId: string; lineTotal: number | null }[];
  code: string;
  subtotal: number;
  shippingAmount: number;
  currency: string;
  originalCurrency: boolean;
  market?: { id: string; currency: string } | null;
}

export const heldCount = {
  _count: { select: { redemptions: { where: { status: 'HELD' } } } },
} as const;
type Counted = Prisma.CouponGetPayload<{ include: typeof heldCount }>;
export async function validateCouponAndCalculateDiscount(
  options: CouponValidationOptions,
  db: Prisma.TransactionClient = prisma,
) {
  const code = options.code.trim().toUpperCase();
  const coupon =
    code &&
    (await db.coupon.findFirst({ include: heldCount, where: { code } }));
  if (!coupon) throw new CouponError('INVALID_COUPON', '优惠券无效或已过期');
  return evaluateCoupon(coupon, options);
}
export function evaluateCoupon(
  coupon: Counted,
  {
    subtotal,
    shippingAmount,
    currency,
    market,
    originalCurrency,
    lines,
  }: CouponValidationOptions,
) {
  const now = new Date();
  if (
    !coupon.isActive ||
    (coupon.startsAt && coupon.startsAt > now) ||
    (coupon.expiresAt &&
      (coupon.promotion ? coupon.expiresAt <= now : coupon.expiresAt < now))
  )
    throw new CouponError('INVALID_COUPON', '优惠券无效或已过期');
  // Unscoped coupons keep the legacy basket's denomination only. Never exchange a threshold.
  const matches =
    coupon.marketId === null && coupon.currency === null
      ? originalCurrency &&
        (!market || market.currency.toUpperCase() === currency)
      : coupon.marketId === market?.id && coupon.currency === currency;
  if (
    !matches ||
    (currency === 'JPY' &&
      ((coupon.type === 'FIXED_AMOUNT' && !coupon.value.isInteger()) ||
        (coupon.minimumAmount && !coupon.minimumAmount.isInteger())))
  )
    throw new CouponError('COUPON_SCOPE', '优惠券不适用于当前市场或币种');

  if (
    coupon.usageLimit !== null &&
    coupon.usageLimit !== undefined &&
    coupon.usageCount + coupon._count.redemptions >= coupon.usageLimit
  ) {
    throw new CouponError('COUPON_LIMIT_REACHED', '优惠券已达使用上限');
  }

  if (coupon.promotion !== null) {
    const config = promotion.safeParse(coupon.promotion);
    if (
      !config.success ||
      !coupon.marketId ||
      !coupon.currency ||
      !coupon.startsAt ||
      !coupon.expiresAt
    )
      throw new CouponError('INVALID_COUPON', '活动配置不可用');
    const targets = new Set(config.data.products);
    const eligible = lines?.filter(line => targets.has(line.productId));
    if (!eligible?.length || eligible.some(l => l.lineTotal === null))
      throw new CouponError('COUPON_SCOPE', '购物车没有适用商品');
    subtotal = eligible
      .reduce((sum, l) => sum.add(l.lineTotal!), new Prisma.Decimal(0))
      .toNumber();
  }
  if (coupon.minimumAmount && subtotal < Number(coupon.minimumAmount)) {
    throw new CouponError(
      'COUPON_MIN_AMOUNT',
      `订单金额需满 ${Number(coupon.minimumAmount).toFixed(2)} 才可使用该优惠券`,
    );
  }

  const value = Number(coupon.value);
  let discountAmount = 0;

  switch (coupon.type) {
    case 'PERCENTAGE':
      discountAmount = new Prisma.Decimal(subtotal)
        .mul(value)
        .div(100)
        .toDecimalPlaces(currency === 'JPY' ? 4 : 2)
        .toNumber();
      break;
    case 'FIXED_AMOUNT':
      discountAmount = Math.min(value, subtotal);
      break;
    case 'FREE_SHIPPING':
      discountAmount = shippingAmount;
      break;
    default:
      discountAmount = 0;
  }

  if (
    coupon.promotion &&
    currency === 'JPY' &&
    !Number.isInteger(discountAmount)
  )
    throw new CouponError('COUPON_SCOPE', '折扣精度不适用于当前币种');
  return {
    coupon,
    discountAmount: priceComponent(discountAmount, currency),
    shippingAmount,
  };
}
