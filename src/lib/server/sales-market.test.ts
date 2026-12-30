/** @jest-environment node */
import { Prisma } from '@prisma/client';
import { eligibleCurrency, marketOptions, type Market } from './sales-market';

const zero = new Prisma.Decimal(0);
const market = {
  currency: 'USD',
  allowedCurrencies: [],
  tradeCurrency: null,
  salesEnabled: true,
  requiresNationalId: false,
  languages: ['en-US'],
  restrictedCategories: [],
  restrictedProducts: [],
  quoteTtlSeconds: 300,
  taxRate: zero,
  dutyRate: zero,
  insuranceRate: zero,
  shippingZones: [{ enabled: true, baseFee: zero }],
} as unknown as Market;

test('legacy markets only offer their own currency', () => {
  expect(marketOptions(market)).toMatchObject({
    preferred: 'USD',
    currencies: ['USD'],
  });
  expect(eligibleCurrency(market, 'USD')).toBe(true);
  expect(eligibleCurrency(market, 'EUR')).toBe(false);
});

test('an unsupported preferred currency must not let a secondary currency through', () => {
  expect(
    eligibleCurrency(
      { ...market, tradeCurrency: 'XYZ', allowedCurrencies: ['XYZ', 'USD'] },
      'USD',
    ),
  ).toBe(false);
});

test('zero fees can be shared; unsupported precision and nonzero foreign fees cannot', () => {
  const multi = {
    ...market,
    currency: 'JPY',
    allowedCurrencies: ['JPY', 'USD'],
  };
  expect(eligibleCurrency(multi, 'USD')).toBe(true);
  const priced = {
    ...multi,
    shippingZones: [
      { ...market.shippingZones[0], baseFee: new Prisma.Decimal('0.5') },
    ],
  };
  expect(eligibleCurrency(priced, 'JPY')).toBe(false);
  expect(eligibleCurrency(priced, 'USD')).toBe(false);
  expect(eligibleCurrency({ ...multi, insuranceRate: null }, 'JPY')).toBe(
    false,
  );
});

test('a lane explicitly priced in EUR supports EUR without relabelling it to USD', () => {
  const eu = {
    ...market,
    allowedCurrencies: ['USD', 'EUR'],
    shippingZones: [
      {
        ...market.shippingZones[0],
        feeCurrency: 'EUR',
        baseFee: new Prisma.Decimal('3.25'),
      },
    ],
  };
  expect(eligibleCurrency(eu, 'EUR')).toBe(true);
  expect(eligibleCurrency(eu, 'USD')).toBe(false);
});
