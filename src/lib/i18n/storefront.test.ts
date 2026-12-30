import { createTranslator } from './dictionary';
import { resolveLocale, switchTarget } from './locale';

test('exact route, choice, store default; no prefix matching by accident', () => {
  expect(resolveLocale('en-US', 'zh-CN', 'zh-CN')).toBe('en-US');
  expect(resolveLocale('english', 'zh-CN', 'en-US')).toBe('zh-CN');
  expect(resolveLocale(undefined, 'unsupported', 'zh-CN')).toBe('zh-CN');
  expect(resolveLocale('zh', 'de-DE', 'bogus')).toBe('en-US');
});
test('language switching only replaces an existing home locale, preserving shopping state', () => {
  expect(switchTarget('/en-US', '?q=test', 'zh-CN')).toBe('/zh-CN?q=test');
  expect(switchTarget('/products', '?search=a%20b&page=2', 'zh-CN')).toBe(
    '/products?search=a%20b&page=2',
  );
});
test('missing product copy uses the component fallback, not a technical key', () => {
  expect(createTranslator({})('resetFilters') || 'Reset filters').toBe(
    'Reset filters',
  );
});

test('the published directory constrains explicit routes and subsequent saved preferences', () => {
  expect(resolveLocale('zh-CN', 'en-US', 'en-US', ['zh-CN', 'en-US'])).toBe(
    'zh-CN',
  );
  expect(resolveLocale(undefined, 'zh-CN', 'en-US', ['en-US'])).toBe('en-US');
  expect(resolveLocale('en-US', 'en-US', 'zh-CN', ['zh-CN'])).toBe('zh-CN');
});
