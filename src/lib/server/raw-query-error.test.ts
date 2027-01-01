/** @jest-environment node */
import { rawQueryCode } from './raw-query-error';

it('distinguishes missing relations from retryable raw SQL conflicts', () => {
  const meta = { driverAdapterError: { cause: { originalCode: '42P01' } } };
  expect(rawQueryCode({ code: 'P2010', meta })).toBe('42P01');
  expect(rawQueryCode({ code: 'P2010', meta: { code: '40001' } })).toBe(
    '40001',
  );
  expect(rawQueryCode({ code: 'P2021', meta })).toBeUndefined();
  expect(rawQueryCode(new Error('42P01'))).toBeUndefined();
});
