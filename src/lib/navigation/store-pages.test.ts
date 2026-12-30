import { pageInput, pageLinks } from './store-pages';
const page = {
  slug: 'size-guide',
  locale: 'en-US',
  scope: 'store',
  title: 'Size guide',
  body: 'Measure first',
  image: '/icons/share.svg',
  alt: 'Tape',
  order: 2,
  header: true,
  footer: true,
};
it('uses immutable page IDs and market-localized links, not raw URLs or policy routes', () => {
  const gb = { ...page, id: 'gb', scope: 'GB', title: 'UK sizes' };
  const rows = [
    { ...page, id: 'default' },
    gb,
    { ...gb, id: 'other', locale: 'zh-CN', title: '尺码' },
  ];
  expect(pageLinks(rows, 'GB', 'en-US')).toMatchObject([
    { id: 'gb', href: '/pages/size-guide', name: 'UK sizes' },
  ]);
  expect(pageLinks(rows, 'US', 'en-US')[0].name).toBe('Size guide');
  expect(pageLinks(rows, 'GB', 'zh-CN')[0].name).toBe('尺码');
  expect(pageLinks(rows, 'US', 'zh-CN')).toEqual([]);
  for (const invalid of [
    { slug: 'admin' },
    { slug: 'privacy' },
    { slug: '../help' },
    { href: 'javascript:void(0)' },
    { image: '//bad.test' },
    { alt: '' },
  ])
    expect(pageInput.safeParse({ ...page, ...invalid }).success).toBe(false);
  expect(pageInput.safeParse(page).success).toBe(true);
});
