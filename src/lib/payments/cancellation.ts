import { audit } from '@/lib/server/admin-audit';
import { repairForCancellation } from './initialize-stripe';
import { prisma } from '@/lib/prisma';
import { stripe, confirmPayment } from '@/lib/stripe';
import {
  recordPaymentReview,
  reconcileStripePayment,
} from './apply-stripe-transition';
import { settleCoupon } from './coupon-holds';
import { settleReservations } from './reservations';
import { isPaymentIntentAmountMatching } from './stripe-transition';

export function deadline(now = new Date()) {
  const seconds = Number(process.env.ORDER_TIMEOUT_SECONDS);
  const date = new Date(+now + seconds * 1000);
  return Number.isSafeInteger(seconds) && seconds > 0 && Number.isFinite(+date)
    ? date
    : null;
}
class Review extends Error {}
async function claim(id: string, by: string) {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM orders WHERE id=${id} FOR UPDATE`;
    const order = await tx.order.findUnique({
      where: { id },
      include: { payments: true, initialization: true, items: true },
    });
    if (!order || order.status !== 'PENDING') return order;
    if (!order.cancellationStartedAt) {
      const startedAt = new Date();
      if (by !== 'timeout')
        await audit(tx, by, 'cancel.claim', id, startedAt.toISOString());
      await tx.order.update({
        where: { id },
        data: { cancellationStartedAt: startedAt, cancellationBy: by },
      });
    }
    return order;
  });
}
async function releaseUninitialized(id: string) {
  return prisma.$transaction(async tx => {
    const claim = await tx.order.updateMany({
      where: {
        id,
        status: 'PENDING',
        payments: { none: {} },
        initialization: null,
        cancellationStartedAt: { not: null },
      },
      data: { status: 'CANCELLED', cancellationError: null },
    });
    if (!claim.count) return false;
    await settleReservations(
      tx,
      await tx.orderItem.findMany({ where: { orderId: id } }),
      'RELEASE',
    );
    await settleCoupon(tx, id, 'RELEASED');
    return true;
  });
}
export async function cancelOrder(id: string, by: string) {
  const order = await claim(id, by);
  if (!order) return 'MISSING';
  if (order.status !== 'PENDING')
    return order.status === 'CANCELLED' ? 'ALREADY' : 'BLOCKED';
  const payment = order.payments[0];
  const pi = payment?.providerTransactionId;
  try {
    if (
      !order.items.length ||
      order.items.some(i => i.reservationStatus === null)
    )
      throw new Review('LEGACY_HOLD');
    if (!payment) {
      if (order.initialization) {
        await repairForCancellation(order);
        throw new Review('RECHECK_REPAIRED_INTENT');
      }
      if (await releaseUninitialized(id)) return 'CANCELLED';
    } else {
      if (
        !pi ||
        order.payments.length !== 1 ||
        payment.provider !== 'stripe' ||
        !['PENDING', 'PROCESSING'].includes(payment.status) ||
        (order.initialization &&
          (order.initialization.paymentId !== payment.id ||
            order.initialization.providerTransactionId !== pi)) ||
        !payment.amount.equals(order.totalAmount) ||
        payment.currency.toUpperCase() !== order.currency.toUpperCase() ||
        (await prisma.payment.count({
          where: { provider: 'stripe', providerTransactionId: pi },
        })) !== 1
      )
        throw new Review('PAYMENT_CONFLICT');
      const { data } = await confirmPayment(pi);
      if (
        !data ||
        data.id !== pi ||
        !isPaymentIntentAmountMatching({
          storedAmount: Number(payment.amount),
          storedCurrency: payment.currency,
          stripeCurrency: data.currency,
          stripeAmountInMinorUnits: data.amount,
        }) ||
        data.metadata?.orderId !== order.id ||
        data.metadata?.userId !== order.userId
      )
        throw new Review('UNVERIFIED_INTENT');
      let observed:
        | typeof data
        | Awaited<
            ReturnType<NonNullable<typeof stripe>['paymentIntents']['cancel']>
          > = data;
      if (
        [
          'requires_payment_method',
          'requires_confirmation',
          'requires_action',
        ].includes(data.status)
      ) {
        if (!stripe || data.amount_received !== 0)
          throw new Review('UNVERIFIED_INTENT');
        observed = await stripe.paymentIntents.cancel(
          pi,
          {},
          { idempotencyKey: `cancel:${id}` },
        );
      }
      if (
        !['canceled', 'succeeded'].includes(observed.status) ||
        (observed.status === 'canceled' && observed.amount_received !== 0)
      )
        throw new Review('PAYMENT_PENDING');
      const result = await reconcileStripePayment({
        ownerId: order.userId,
        paymentId: payment.id,
        paymentIntentId: pi,
        observedId: observed.id,
        eventType: `payment_intent.${observed.status}`,
        stripeStatus: observed.status,
        stripeCurrency: observed.currency,
        stripeAmountInMinorUnits: observed.amount,
        receivedMinor: observed.amount_received,
        metadata: observed.metadata,
      });
      if (
        result.paymentStatus === 'CANCELLED' &&
        result.orderStatus === 'CANCELLED'
      )
        return result.firstApplied ? 'CANCELLED' : 'ALREADY';
    }
    throw new Review('STATE_CHANGED');
  } catch (error) {
    const reason =
      error instanceof Review ? error.message : 'CANCELLATION_RETRY';
    const updated = await prisma.order.updateMany({
      where: { id, status: 'PENDING' },
      data: { cancellationError: reason },
    });
    if (!updated.count) {
      const current = await prisma.order.findUnique({ where: { id } });
      return current?.status === 'CANCELLED' ? 'ALREADY' : 'BLOCKED';
    }
    if (pi) await recordPaymentReview(pi, reason);
    return 'REVIEW';
  }
}
export async function scanExpired(now = new Date()) {
  const result = {
    enabled: !!deadline(now),
    scanned: 0,
    cancelled: 0,
    skipped: 0,
    failed: 0,
  };
  if (!result.enabled) return result;
  let after = '';
  for (;;) {
    const rows = await prisma.order.findMany({
      where: {
        status: 'PENDING',
        cancelAfter: { not: null },
        id: { gt: after },
      },
      orderBy: { id: 'asc' },
      take: 50,
      select: { id: true, cancelAfter: true },
    });
    if (!rows.length) break;
    for (const row of rows) {
      after = row.id;
      result.scanned++;
      if (!row.cancelAfter || row.cancelAfter > now) {
        result.skipped++;
        continue;
      }
      const status = await cancelOrder(row.id, 'timeout').catch(() => 'REVIEW');
      if (status === 'CANCELLED') result.cancelled++;
      else if (status === 'REVIEW') result.failed++;
      else result.skipped++;
    }
  }
  return result;
}
