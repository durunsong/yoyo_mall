import {
  adminEntries,
  currentEntry,
  searchEntries,
  queueWhere,
} from './admin-navigation';

it.each(['ADMIN', 'SUPER_ADMIN'])(
  'keeps menu, search and deep links aligned for %s',
  role => {
    const entries = adminEntries(role, 'zh-CN');
    expect(new Set(entries.map(e => e.group)).size).toBe(9);
    expect(new Set(entries.map(e => e.url)).size).toBe(entries.length);
    for (const entry of entries) {
      expect(
        searchEntries(role, 'en-US', entry.title).map(e => e.url),
      ).toContain(entry.url);
      expect(currentEntry(entries, entry.url)?.url).toBe(entry.url);
    }
    expect(currentEntry(entries, '/admin/orders/abc')?.url).toBe(
      '/admin/orders',
    );
    expect(currentEntry(entries, '/admin/products-shadcn')).toBeUndefined();
    expect(searchEntries(role, 'zh-CN', 'Stripe')[0]?.url).toEqual(
      '/admin/settings#payment',
    );
  },
);
it.each([null, 'CUSTOMER', 'unknown'])('hides all links from %s', role => {
  expect(adminEntries(role, 'zh-CN')).toEqual([]);
  expect(searchEntries(role, 'en-US', 'orders')).toEqual([]);
});
it('does not confuse active fulfillment with the single processing status', () => {
  expect(queueWhere('ACTIVE')).toEqual({
    status: { in: ['CONFIRMED', 'PROCESSING', 'SHIPPED'] },
  });
  expect(queueWhere('PROCESSING')).toEqual({ status: 'PROCESSING' });
  expect(queueWhere('PENDING')).toEqual({ status: 'PENDING' });
});
