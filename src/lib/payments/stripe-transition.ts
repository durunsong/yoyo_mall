import type { OrderStatus, PaymentStatus } from '@prisma/client';

export type InventoryAction = 'NONE' | 'COMMIT' | 'RELEASE';

export interface StripePaymentTransition {
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  inventoryAction: InventoryAction;
}

export function resolveStripePaymentTransition(
  eventType: string,
  stripeStatus: string,
): StripePaymentTransition {
  if (
    eventType === 'payment_intent.succeeded' ||
    stripeStatus === 'succeeded'
  ) {
    return {
      paymentStatus: 'COMPLETED',
      orderStatus: 'CONFIRMED',
      inventoryAction: 'COMMIT',
    };
  }

  if (eventType === 'payment_intent.payment_failed') {
    return {
      paymentStatus: 'FAILED',
      orderStatus: 'CANCELLED',
      inventoryAction: 'RELEASE',
    };
  }

  if (eventType === 'payment_intent.canceled' || stripeStatus === 'canceled') {
    return {
      paymentStatus: 'CANCELLED',
      orderStatus: 'CANCELLED',
      inventoryAction: 'RELEASE',
    };
  }

  if (stripeStatus === 'processing') {
    return {
      paymentStatus: 'PROCESSING',
      orderStatus: 'PENDING',
      inventoryAction: 'NONE',
    };
  }

  return {
    paymentStatus: 'PENDING',
    orderStatus: 'PENDING',
    inventoryAction: 'NONE',
  };
}

// 货币映射
export const SUPPORTED_CURRENCIES = {
  USD: 'usd',
  EUR: 'eur',
  GBP: 'gbp',
  JPY: 'jpy',
  CNY: 'cny',
} as const;

export class InvalidPaymentAmount extends Error {}

// Keep the scale of historical payments separate from the new-checkout allowlist.
const ZERO_DECIMAL_CURRENCIES = new Set([
  'bif',
  'clp',
  'djf',
  'gnf',
  'jpy',
  'kmf',
  'krw',
  'mga',
  'pyg',
  'rwf',
  'ugx',
  'vnd',
  'vuv',
  'xaf',
  'xof',
  'xpf',
]);

const HISTORICAL_CURRENCIES = new Set(Intl.supportedValuesOf('currency'));

function stripeScale(currency: string) {
  return ZERO_DECIMAL_CURRENCIES.has(currency.toLowerCase()) ? 1 : 100;
}

export function isCheckoutAmount(amount: number, currency: string): boolean {
  return Object.hasOwn(SUPPORTED_CURRENCIES, currency.toUpperCase()) && isStripeAmount(amount, currency);
}

// Check the round trip, not whether amount * 100 is integral (e.g. 0.29).
export function isStripeAmount(amount: number, currency: string): boolean {
  if (!HISTORICAL_CURRENCIES.has(currency.toUpperCase())) return false;
  const scale = stripeScale(currency);
  const minor = Math.round(amount * scale);
  return amount >= 0 && Number.isSafeInteger(minor) && minor / scale === amount;
}

export function fromStripeMinorUnits(amount: number, currency: string): number {
  if (!Number.isSafeInteger(amount) || !isStripeAmount(amount / stripeScale(currency), currency)) {
    throw new InvalidPaymentAmount('支付币种或金额精度无效');
  }
  return amount / stripeScale(currency);
}

export function toStripeMinorUnits(amount: number, currency: string): number {
  if (!isStripeAmount(amount, currency)) {
    throw new InvalidPaymentAmount('支付币种或金额精度无效');
  }
  return Math.round(amount * stripeScale(currency));
}

export function isPaymentIntentAmountMatching({
  stripeAmountInMinorUnits,
  storedAmount,
  stripeCurrency,
  storedCurrency,
}: {
  stripeAmountInMinorUnits: number;
  storedAmount: number;
  stripeCurrency: string;
  storedCurrency: string;
}): boolean {
  return (
    isStripeAmount(storedAmount, storedCurrency) &&
    stripeAmountInMinorUnits ===
      toStripeMinorUnits(storedAmount, storedCurrency) &&
    stripeCurrency.toLowerCase() === storedCurrency.toLowerCase()
  );
}
