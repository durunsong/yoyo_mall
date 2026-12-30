/** @jest-environment node */
import { convertedMinor } from './reporting-currency';
test('rounds each event in target minor units without applying retail endings', () => {
  expect(convertedMinor(1, '0.5', 'EUR', 'USD')).toBe(1);
  expect(convertedMinor(100, '150.5', 'USD', 'JPY')).toBe(151);
  expect(convertedMinor(1, '0.005', 'JPY', 'USD')).toBe(1);
  expect(convertedMinor(1, '0.004999999999', 'JPY', 'USD')).toBe(0);
  expect(() => convertedMinor(1e12, '10000000', 'USD', 'EUR')).toThrow();
});
