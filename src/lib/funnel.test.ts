import { metrics, type FunnelPoint } from './funnel';
import { reportShopping } from './performance';
const point = (
  visitId: string,
  kind: string,
  productId = 'A',
  attempt: string | null = null,
): FunnelPoint => ({
  visitId,
  kind,
  productId,
  attempt,
  market: 'GLOBAL',
  currency: 'USD',
  at: new Date(1),
});
it('uses observed denominators, not unrelated adds, refunds or repeated payments', () => {
  const rows = ['a', 'b', 'c', 'd'].map(s => point(s, 'detail'));
  rows.push(
    point('d', 'add', 'B'),
    point('z', 'add'),
    point('a', 'add'),
    point('a', 'add'),
    point('c', 'add'),
    point('a', 'checkout', 'A', '1'),
    point('b', 'checkout', 'A', '2'),
    point('a', 'purchase', 'A', '1'),
    point('a', 'purchase', 'A', '1'),
    point('a', 'purchase', 'A', '3'),
    { ...point('f', 'add'), currency: 'JPY' },
  );
  expect(metrics(rows)).toMatchObject([
    {
      views: 4,
      adds: 2,
      attempts: 2,
      purchases: 1,
      addRate: 0.5,
      completionRate: 0.5,
    },
    { views: 0, addRate: null, completionRate: null },
  ]);
});
it('sends nothing until opted in and ignores failed receivers', async () => {
  const original = global.fetch;
  global.fetch = jest.fn().mockRejectedValue(Error('offline'));
  process.env.NEXT_PUBLIC_SHOPPING_ANALYTICS = '1';
  try {
    reportShopping('detail', 'USD', 'product');
    expect(fetch).not.toHaveBeenCalled();
    sessionStorage.setItem('shopping-opt-in', String(Date.now() - 1000));
    reportShopping('detail', 'USD', 'product');
    expect(fetch).not.toHaveBeenCalled();
    sessionStorage.setItem('shopping-opt-in', String(Date.now() + 60000));
    reportShopping('detail', 'USD', 'product');
    expect(fetch).toHaveBeenCalledTimes(1);
    process.env.NEXT_PUBLIC_SHOPPING_ANALYTICS = '0';
    reportShopping('detail', 'USD', 'product');
    expect(fetch).toHaveBeenCalledTimes(1);
  } finally {
    sessionStorage.clear();
    delete process.env.NEXT_PUBLIC_SHOPPING_ANALYTICS;
    global.fetch = original;
  }
});
