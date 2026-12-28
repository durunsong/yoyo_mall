/**
 * 订单基础计价工具
 * 统一维护运费、税费等计算逻辑，避免前后端重复写死
 */

export const SHIPPING_FREE_THRESHOLD = 99;
export const SHIPPING_FLAT_RATE = 9.99;
export const TAX_RATE = 0.08; // 8%
export const DUTY_RATE_DEFAULT = 0.05;

export type ShippingZonePricing = {
  baseFee?: number;
  perKgFee?: number;
  freeShippingThreshold?: number;
  fuelSurcharge?: number;
  maxWeight?: number;
};

export type ShippingCalcOptions = {
  currency?: string;
  zone?: ShippingZonePricing | null;
  totalWeightKg?: number;
  fuelSurcharge?: number;
};

export type DutyCalcOptions = {
  currency?: string;
  rate?: number;
  minDeclaredValue?: number;
};

export type CheckoutTotalsInput = {
  subtotal: number;
  shipping: number;
  tax: number;
  discount?: number;
};

export type CheckoutTotals = CheckoutTotalsInput & { discount: number; total: number };

export function roundCurrency(value: number) {
  return Number(value.toFixed(2));
}

// All order rates have at most 4 decimals; shipping uses two 2-decimal factors.
// Keep that full precision for JPY so the order can reject fractional units.
export function priceComponent(value: number, currency?: string) {
  return currency === 'JPY' ? Number(value.toFixed(4)) : roundCurrency(value);
}

export function calculateCheckoutTotals({
  subtotal,
  shipping,
  tax,
  discount = 0,
}: CheckoutTotalsInput): CheckoutTotals {
  const normalizedSubtotal = roundCurrency(Math.max(0, subtotal));
  const normalizedShipping = roundCurrency(Math.max(0, shipping));
  const normalizedTax = roundCurrency(Math.max(0, tax));
  const normalizedDiscount = roundCurrency(
    Math.min(Math.max(0, discount), normalizedSubtotal + normalizedShipping + normalizedTax),
  );

  return {
    subtotal: normalizedSubtotal,
    shipping: normalizedShipping,
    tax: normalizedTax,
    discount: normalizedDiscount,
    total: roundCurrency(
      Math.max(0, normalizedSubtotal + normalizedShipping + normalizedTax - normalizedDiscount),
    ),
  };
}

export function calculateShippingAmount(
  subtotal: number,
  options?: ShippingCalcOptions,
) {
  if (!options?.zone) {
    return subtotal >= SHIPPING_FREE_THRESHOLD ? 0 : SHIPPING_FLAT_RATE;
  }

  const threshold = options.zone.freeShippingThreshold ?? SHIPPING_FREE_THRESHOLD;
  if (threshold > 0 && subtotal >= threshold) {
    return 0;
  }

  const baseFee = options.zone.baseFee ?? SHIPPING_FLAT_RATE;
  const perKgFee = options.zone.perKgFee ?? 0;
  const totalWeight = Math.max(options.totalWeightKg ?? 1, 0);
  const fuelSurcharge = options.zone.fuelSurcharge ?? options.fuelSurcharge ?? 0;

  const amount = baseFee + perKgFee * totalWeight + fuelSurcharge;
  return priceComponent(amount, options.currency);
}

export function calculateTaxAmount(subtotal: number, rate: number = TAX_RATE, currency?: string) {
  if (rate <= 0) {
    return 0;
  }
  return priceComponent(subtotal * rate, currency);
}

export function calculateDutyAmount(
  declaredValue: number,
  options: DutyCalcOptions = {},
) {
  const rate = options.rate ?? DUTY_RATE_DEFAULT;
  if (rate <= 0) {
    return 0;
  }

  if (options.minDeclaredValue && declaredValue <= options.minDeclaredValue) {
    return 0;
  }

  return priceComponent(declaredValue * rate, options.currency);
}

export function calculateInsuranceAmount(declaredValue: number, rate = 0.01, currency?: string) {
  if (!declaredValue || rate <= 0) {
    return 0;
  }

  return priceComponent(declaredValue * rate, currency);
}
