import { recordMessage, deliverMessage } from '@/lib/server/order-messages';
import { scheduleShopping, settlement } from '@/lib/server/funnel';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { settleCoupon } from './coupon-holds';
import {
  isPaymentIntentAmountMatching,
  resolveStripePaymentTransition,
} from './stripe-transition';
import { ReservationConflict, settleReservations } from './reservations';

export class StripePaymentTransitionError extends Error {
  constructor(
    message: string,
    public readonly code:
      | 'PAYMENT_NOT_FOUND'
      | 'AMOUNT_MISMATCH'
      | 'RESERVATION_REVIEW_REQUIRED'
      | 'INVENTORY_CONFLICT'
      | 'PAYMENT_CONFLICT'
      | 'IDENTITY_MISMATCH',
  ) {
    super(message);
    this.name = 'StripePaymentTransitionError';
  }
}
interface Observation {
  paymentIntentId: string;
  observedId?: string;
  paymentId?: string;
  ownerId?: string;
  metadata?: Record<string, string>;
  eventType: string;
  stripeStatus: string;
  stripeAmountInMinorUnits: number;
  receivedMinor?: number;
  stripeCurrency: string;
  lastPaymentError?: string;
  eventTime?: Date;
}
export async function recordPaymentReview(
  providerTransactionId: string,
  reason: string,
) {
  const key = { providerTransactionId, reason };
  await prisma.paymentReview.upsert({
    where: { providerTransactionId_reason: key },
    create: key,
    update: { lastSeen: new Date(), resolvedAt: null },
  });
}
// Retry only rolled-back database work. Never issue a second channel request here.
export async function reconcileStripePayment(input: Observation) {
  for (let attempt = 0; ; attempt++) {
    try {
      const result = await prisma.$transaction(
        tx => applyStripePaymentTransition(tx, input),
        { isolationLevel: 'Serializable' },
      );
      if (result.paymentStatus === 'COMPLETED') scheduleShopping(() => settlement(result.orderId));
      if (result.firstApplied && result.paymentStatus === 'COMPLETED') {
        await deliverMessage(result.orderId, `paid:${result.paymentId}`).catch(() => undefined);
      }
      return result;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034' &&
        attempt < 2
      )
        continue;
      await recordPaymentReview(
        input.paymentIntentId,
        error instanceof StripePaymentTransitionError
          ? error.code
          : 'COMMIT_FAILED',
      );
      throw error;
    }
  }
}
export async function applyStripePaymentTransition(
  tx: Prisma.TransactionClient,
  input: Observation,
) {
  const {
    paymentIntentId,
    eventType,
    stripeStatus,
    stripeAmountInMinorUnits,
    stripeCurrency,
  } = input;
  const matches = await tx.payment.findMany({
    where: { provider: 'stripe', providerTransactionId: paymentIntentId },
    take: 2,
    include: { order: { include: { items: true } } },
  });
  const payment = matches[0];
  if (!payment)
    throw new StripePaymentTransitionError(
      '支付记录不存在',
      'PAYMENT_NOT_FOUND',
    );
  const { order } = payment;
  if (
    matches.length !== 1 ||
    (input.observedId !== undefined && input.observedId !== paymentIntentId) ||
    (input.paymentId !== undefined && input.paymentId !== payment.id) ||
    (input.ownerId !== undefined && input.ownerId !== order.userId) ||
    (input.metadata?.orderId !== undefined &&
      input.metadata.orderId !== order.id) ||
    (input.metadata?.userId !== undefined &&
      input.metadata.userId !== order.userId)
  )
    throw new StripePaymentTransitionError(
      '支付归属不一致',
      'IDENTITY_MISMATCH',
    );
  const transition = resolveStripePaymentTransition(eventType, stripeStatus);
  const paid = transition.paymentStatus === 'COMPLETED';
  if (
    !isPaymentIntentAmountMatching({
      stripeAmountInMinorUnits,
      stripeCurrency,
      storedCurrency: payment.currency,
      storedAmount: Number(payment.amount),
    }) ||
    !payment.amount.equals(order.totalAmount) ||
    payment.currency.toUpperCase() !== order.currency.toUpperCase() ||
    (paid && input.receivedMinor !== stripeAmountInMinorUnits)
  )
    throw new StripePaymentTransitionError(
      'Stripe支付金额或币种与订单不匹配',
      'AMOUNT_MISMATCH',
    );
  const conflict = () =>
    new StripePaymentTransitionError(
      '支付状态冲突，请核对渠道',
      'PAYMENT_CONFLICT',
    );
  const result = { paymentId: payment.id, orderId: order.id };
  async function existing() {
    const current = await tx.payment.findUniqueOrThrow({
      where: { id: payment.id },
      include: { order: { select: { status: true } } },
    });
    if (
      (paid && !['COMPLETED', 'REFUNDED'].includes(current.status)) ||
      ['PENDING', 'PROCESSING'].includes(current.status)
    )
      throw conflict();
    return {
      ...result,
      paymentStatus: current.status,
      orderStatus: current.order.status,
      inventoryAction: 'NONE' as const,
      firstApplied: false,
    };
  }
  if (!['PENDING', 'PROCESSING'].includes(payment.status)) return existing();
  const now = new Date();
  const paidAt = input.eventTime ?? now;
  const metadata = {
    ...(payment.metadata &&
    typeof payment.metadata === 'object' &&
    !Array.isArray(payment.metadata)
      ? payment.metadata
      : {}),
    stripeStatus,
    updatedAt: now.toISOString(),
    ...(paid
      ? {
          completedAt: paidAt.toISOString(),
          timeSource: input.eventTime ? 'event' : 'confirmation',
        }
      : {}),
    ...(input.lastPaymentError
      ? { lastError: input.lastPaymentError, failedAt: now.toISOString() }
      : {}),
    ...(stripeStatus === 'canceled' ? { canceledAt: now.toISOString() } : {}),
  };
  const update = await tx.payment.updateMany({
    where: { id: payment.id, status: payment.status },
    data: {
      status: transition.paymentStatus,
      metadata,
      ...(paid ? { paidAt, receivedMinor: input.receivedMinor } : {}),
    },
  });
  if (update.count !== 1) return existing();
  const changed = await tx.order.updateMany({
    where: {
      id: order.id,
      status: {
        in:
          transition.paymentStatus === 'CANCELLED'
            ? ['PENDING', 'PROCESSING', 'CANCELLED']
            : ['PENDING', 'PROCESSING'],
      },
    },
    data: { status: transition.orderStatus, ...(transition.inventoryAction !== 'NONE' ? { cancellationError: null } : {}) },
  });
  if (changed.count !== 1) throw conflict();
  if (transition.inventoryAction !== 'NONE') {
    try {
      await settleReservations(tx, order.items, transition.inventoryAction);
    } catch (error) {
      if (error instanceof ReservationConflict)
        throw new StripePaymentTransitionError(error.message, error.code);
      throw error;
    }
    await settleCoupon(tx, order.id, paid ? 'REDEEMED' : 'RELEASED');
  }
  if (paid) await recordMessage(tx,order.id,{
    kind:'paid',id:payment.id,currency:payment.currency,amount:payment.amount.toNumber(),
  });
  return { ...result, ...transition, firstApplied: true };
}
