import { SUPPORT_HREF, serviceLinks, optionalInfo, serviceTitle } from '@/lib/navigation/support';

describe('support navigation', () => {
  it('keeps the support entry on the first-party support page', () => {
    expect(SUPPORT_HREF).toBe('/support');
  });
});


test('service destinations match both languages and empty optional info pages stay out of navigation', () => {
  const paths = ['/shipping', '/returns', '/contact', '/privacy', '/terms'];
  for (const locale of ['en-US', 'zh-CN'] as const)
    expect(serviceLinks(locale).map(link => link.href)).toEqual(paths);
  expect(optionalInfo('/careers')).toBe(true);
  expect(optionalInfo('/account/orders')).toBe(false);
});

test('Japanese service titles stay in Japanese', () => {
  expect(serviceTitle('help', 'ja-JP')).toBe('ヘルプセンター');
  expect(serviceTitle('shipping', 'ja-JP')).toBe('配送について');
});
