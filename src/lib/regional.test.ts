import {
  regionalLocale,
  regionalError,
  regionSchema,
  marketLanguage,
} from './regional';
const rules = {
  language: 'ja-JP',
  format: 'ja-JP',
  postalDigits: 7,
  split: 3,
  callingCode: '81',
  trunk: true,
  domesticMin: 10,
  domesticMax: 11,
};
it('checks the configured destination, not the UI language', () => {
  const addr = { postalCode: '100-0001', phone: '+81 90 1234 5678' };
  expect(regionalError(rules, addr)).toBeUndefined();
  expect(regionalError(rules, { ...addr, postalCode: '10001' })).toBe(
    'postalCode',
  );
  expect(regionalError(rules, { ...addr, phone: '+33 611111111' })).toBe(
    'phone',
  );
  expect(regionalError(null, { phone: '', postalCode: '' })).toBeUndefined();
  expect(regionSchema.safeParse({ ...rules, split: 8 }).success).toBe(false);
  expect(marketLanguage('en-US', ['ja-JP', 'en-US'], 'ja-JP')).toBe('en-US');
  expect(marketLanguage('ja-JP', ['en-US'], 'ja-JP')).toBe('en-US');
});
it('restricts only confirmed markets and preserves permitted choices', () => {
  const jp = { languages: ['ja-JP', 'en-US'], defaultLanguage: 'ja-JP' };
  expect(regionalLocale('zh-CN', jp)).toBe('ja-JP');
  expect(regionalLocale('zh-CN', undefined)).toBe('zh-CN');
  expect(regionalLocale('en-US', jp)).toBe('en-US');
});
