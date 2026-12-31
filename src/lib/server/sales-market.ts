import { region } from '../regional';
import type { MarketConfig, ShippingZone, Prisma } from '@prisma/client';
import {
  isCheckoutAmount,
  SUPPORTED_CURRENCIES,
} from '@/lib/payments/stripe-transition';

export type Market = MarketConfig & { shippingZones: ShippingZone[] };

export function marketOptions(market: MarketConfig) {
  return {
    preferred: market.tradeCurrency ?? market.currency.toUpperCase(),
    currencies: market.allowedCurrencies.length
      ? market.allowedCurrencies
      : [market.currency.toUpperCase()],
    languages: market.languages,
    region: region(market.regionalRules),
    restrictedCategories: market.restrictedCategories,
    restrictedProducts: market.restrictedProducts,
  };
}

export function pricePolicy(market: MarketConfig) {
  const { taxRate, dutyRate, dutyThreshold, insuranceRate, quoteTtlSeconds } =
    market;
  if (
    (market.policyRevision > 0 && !market.policyApproval?.trim()) ||
    !taxRate ||
    !dutyRate ||
    !insuranceRate ||
    !quoteTtlSeconds ||
    quoteTtlSeconds < 1 ||
    (dutyRate.gt(0) && !dutyThreshold) ||
    [
      taxRate,
      dutyRate,
      dutyThreshold,
      insuranceRate,
      market.minOrderAmount,
    ].some(n => n?.lt(0))
  ) {
    return null;
  }
  return { taxRate, dutyRate, dutyThreshold, insuranceRate, quoteTtlSeconds };
}

export function pricedZone(
  zone: ShippingZone,
): zone is ShippingZone & { baseFee: Prisma.Decimal } {
  return (
    !!zone.baseFee &&
    ![
      zone.baseFee,
      zone.perKgFee,
      zone.fuelSurcharge,
      zone.freeShippingThreshold,
      zone.maxWeight,
    ].some(n => n?.lt(0))
  );
}

// Fees and thresholds have an existing denomination. Zero is currency-neutral;
// a non-zero amount must never acquire a new label just because a preference changed.
function usable(
  market: MarketConfig,
  currency: string,
  values: (Prisma.Decimal | null)[],
) {
  return values.every(
    n =>
      !n ||
      n.isZero() ||
      (currency === market.currency.toUpperCase() &&
        isCheckoutAmount(n.toNumber(), currency)),
  );
}

export function eligibleZone(
  market: MarketConfig,
  zone: ShippingZone,
  currency: string,
) {
  return (
    zone.enabled &&
    pricedZone(zone) &&
    (zone.feeCurrency
      ? zone.feeCurrency === currency
      : currency === market.currency.toUpperCase() || !zone.perKgFee?.gt(0)) &&
    usable(
      zone.feeCurrency ? { ...market, currency: zone.feeCurrency } : market,
      currency,
      [
        zone.baseFee,
        zone.feeCurrency ? zone.perKgFee : null,
        zone.fuelSurcharge,
        zone.freeShippingThreshold,
      ],
    )
  );
}

export function eligibleCurrency(market: Market, currency: string) {
  const { preferred, currencies } = marketOptions(market);
  return (
    market.salesEnabled &&
    (market.regionalRules == null || !!region(market.regionalRules)) &&
    !market.requiresNationalId &&
    currencies.includes(preferred) &&
    Object.hasOwn(SUPPORTED_CURRENCIES, preferred) &&
    currencies.includes(currency) &&
    Object.hasOwn(SUPPORTED_CURRENCIES, currency) &&
    !!pricePolicy(market) &&
    usable(market, currency, [market.minOrderAmount, market.dutyThreshold]) &&
    market.shippingZones.some(zone => eligibleZone(market, zone, currency))
  );
}
