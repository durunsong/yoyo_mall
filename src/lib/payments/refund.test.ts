import { getRefundMinorUnits } from './refund';

describe('getRefundMinorUnits', () => {
  it('defaults to the remaining amount and rejects values above it', () => {
    expect(getRefundMinorUnits(undefined, 1299, 0)).toBe(1299);
    expect(getRefundMinorUnits(5, 1299, 499)).toBe(500);
    expect(() => getRefundMinorUnits(14, 1299, 0)).toThrow(
      '退款金额超过可退金额',
    );
  });
});

it('rejects fractional yen, preserves exact cents and only refunds the balance', () => {
  expect(() => getRefundMinorUnits(4.5, 500, 0, 'JPY')).toThrow();
  expect(getRefundMinorUnits(0.29, 100, 0, 'USD')).toBe(29);
  expect(getRefundMinorUnits(200, 500, 0, 'JPY')).toBe(200);
  expect(getRefundMinorUnits(undefined, 500, 200, 'JPY')).toBe(300);
  expect(() => getRefundMinorUnits(301, 500, 200, 'JPY')).toThrow();
});

it('retains historic zero-decimal refund precision', () => {
  expect(getRefundMinorUnits(100, 1500, 0, 'KRW')).toBe(100);
});

it.each([-1, 0.1, 501])('rejects invalid prior refund metadata %s', previous => {
  expect(() => getRefundMinorUnits(undefined, 500, previous, 'JPY')).toThrow();
});
