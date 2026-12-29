import type { Prisma } from '@prisma/client';
import { CouponError } from '@/lib/coupon';

// Always called in the serializable transaction that priced the basket and counted HELD rows.
export async function holdCoupon(
  tx: Prisma.TransactionClient,
  orderId: string,
  couponId: string,
) {
  if (process.env.PAUSE_COUPON_HOLDS === '1')
    throw new CouponError('COUPON_PAUSED', '优惠券暂不可用');
  await tx.couponRedemption.create({ data: { orderId, couponId } });
}

export async function settleCoupon(
  tx: Prisma.TransactionClient,
  orderId: string,
  status: 'REDEEMED' | 'RELEASED',
) {
  const hold = await tx.couponRedemption.findUnique({ where: { orderId } });
  if (!hold || hold.status === status) return; // A legacy coupon code is not evidence of ownership.
  if (hold.status !== 'HELD') throw Error('COUPON_STATE_CONFLICT');
  const claimed = await tx.couponRedemption.updateMany({
    where: { orderId, status: 'HELD' },
    data: { status },
  });
  if (!claimed.count) throw Error('COUPON_STATE_CONFLICT');
  if (status === 'REDEEMED')
    await tx.coupon.update({
      where: { id: hold.couponId },
      data: { usageCount: { increment: 1 } },
    });
}
