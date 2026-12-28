import { settleCoupon } from './coupon-holds';
import { Prisma } from '@prisma/client';
import type { PaymentStatus } from '@prisma/client';
import {
  isPaymentIntentAmountMatching,
  resolveStripePaymentTransition,
} from './stripe-transition';

import { ReservationConflict, settleReservations } from './reservations';

type TransactionClient = Prisma.TransactionClient;

export class StripePaymentTransitionError extends Error {
  constructor(
    message: string,
    public readonly code:
      | 'PAYMENT_NOT_FOUND'
      | 'AMOUNT_MISMATCH'
      | 'RESERVATION_REVIEW_REQUIRED'
      | 'INVENTORY_CONFLICT',
  ) {
    super(message);
    this.name = 'StripePaymentTransitionError';
  }
}

const isJsonObject = (
  value: Prisma.JsonValue | null,
): value is Prisma.JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export async function applyStripePaymentTransition(
  tx: TransactionClient,
  {
    paymentIntentId,
    eventType,
    stripeStatus,
    stripeAmountInMinorUnits,
    stripeCurrency,
    lastPaymentError,
    paymentId,
  }: {
    paymentIntentId: string;
    eventType: string;
    stripeStatus: string;
    stripeAmountInMinorUnits: number;
    stripeCurrency: string;
    lastPaymentError?: string;
    paymentId?: string;
  },
) {
  const payment = await tx.payment.findFirst({
    where: {
      providerTransactionId: paymentIntentId,
      ...(paymentId ? { id: paymentId } : {}),
    },
    include: {
      order: {
        include: {
          items: true,
        },
      },
    },
  });

  if (!payment) {
    throw new StripePaymentTransitionError(
      '支付记录不存在',
      'PAYMENT_NOT_FOUND',
    );
  }

  if (
    !isPaymentIntentAmountMatching({
      stripeAmountInMinorUnits,
      storedAmount: Number(payment.order.totalAmount),
      stripeCurrency,
      storedCurrency: payment.order.currency,
    }) ||
    !isPaymentIntentAmountMatching({
      stripeAmountInMinorUnits,
      storedAmount: Number(payment.amount),
      stripeCurrency,
      storedCurrency: payment.currency,
    })
  ) {
    throw new StripePaymentTransitionError(
      'Stripe支付金额或币种与订单不匹配',
      'AMOUNT_MISMATCH',
    );
  }

  const transition = resolveStripePaymentTransition(eventType, stripeStatus);
  const existingMetadata = isJsonObject(payment.metadata)
    ? payment.metadata
    : {};
  const metadata: Prisma.InputJsonObject = {
    ...existingMetadata,
    stripeStatus,
    updatedAt: new Date().toISOString(),
    ...(transition.paymentStatus === 'COMPLETED'
      ? { completedAt: new Date().toISOString() }
      : {}),
    ...(transition.paymentStatus === 'FAILED'
      ? {
          failedAt: new Date().toISOString(),
          lastError: lastPaymentError ?? 'Unknown error',
        }
      : {}),
    ...(transition.paymentStatus === 'CANCELLED'
      ? { canceledAt: new Date().toISOString() }
      : {}),
  };

  // The status predicate makes this transition idempotent under retries and concurrent requests.
  const update = await tx.payment.updateMany({
    where: {
      id: payment.id,
      status: { in: ['PENDING', 'PROCESSING'] as PaymentStatus[] },
    },
    data: { status: transition.paymentStatus, metadata },
  });

  if (update.count > 0) {
    const changed = await tx.order.updateMany({
      where: {
        id: payment.orderId,
        status: { in: transition.paymentStatus === 'CANCELLED'
          ? ['PENDING', 'PROCESSING', 'CANCELLED']
          : ['PENDING', 'PROCESSING'] },
      },
      data: { status: transition.orderStatus },
    });

    if (transition.inventoryAction !== 'NONE') {
      if (changed.count !== 1) {
        throw new StripePaymentTransitionError('订单状态已变化，请核对预留', 'INVENTORY_CONFLICT');
      }
      try {
        await settleReservations(tx, payment.order.items, transition.inventoryAction);
      } catch (error) {
        if (error instanceof ReservationConflict) throw new StripePaymentTransitionError(error.message, error.code);
        throw error;
      }
    }

    if (transition.paymentStatus === 'COMPLETED') {
      await settleCoupon(tx, payment.orderId, 'REDEEMED');
    } else if (transition.paymentStatus === 'CANCELLED') {
      await settleCoupon(tx, payment.orderId, 'RELEASED');
    }
  }

  return {
    paymentId: payment.id,
    orderId: payment.orderId,
    paymentStatus: transition.paymentStatus,
    orderStatus: transition.orderStatus,
    inventoryAction: update.count > 0 ? transition.inventoryAction : 'NONE',
    firstApplied: update.count > 0,
  };
}
