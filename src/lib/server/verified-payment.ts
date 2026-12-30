import { isPaymentIntentAmountMatching } from '@/lib/payments/stripe-transition';
import type { Prisma } from '@prisma/client';
type Receipt = {
  status: string;
  currency: string;
  totalAmount: Prisma.Decimal;
  payments: {
    currency: string;
    amount: Prisma.Decimal;
    paidAt: Date | null;
    receivedMinor: Prisma.Decimal | null;
  }[];
};
// Same paid-order fact as the commerce report. Refunds do not imply returned units.
export function verifiedPayment(order: Receipt) {
  const [p] = order.payments;
  return (
    order.payments.length === 1 &&
    !['PENDING', 'CANCELLED'].includes(order.status) &&
    !!p.paidAt &&
    p.amount.equals(order.totalAmount) &&
    !!p.receivedMinor &&
    isPaymentIntentAmountMatching({
      stripeAmountInMinorUnits: Number(p.receivedMinor),
      storedAmount: Number(p.amount),
      stripeCurrency: p.currency,
      storedCurrency: order.currency.toUpperCase(),
    })
  );
}
