export type FunnelPoint = {
  visitId: string;
  kind: string;
  productId: string | null;
  attempt: string | null;
  market: string;
  currency: string;
  at: Date;
};
export function metrics(rows: FunnelPoint[]) {
  const groups = new Map<
    string,
    {
      counts: Record<string, number>;
      market: string;
      currency: string;
      views: Set<string>;
      adds: Set<string>;
      products: Set<string>;
      attempts: Set<string>;
      purchases: Set<string>;
    }
  >();
  for (const row of [...rows].sort((a, b) => +a.at - +b.at)) {
    const { visitId, productId, market, currency, kind, attempt } = row;
    const key = market + ':' + currency;
    if (!groups.has(key))
      groups.set(key, {
        market,
        currency,
        counts: {},
        views: new Set(),
        adds: new Set(),
        products: new Set(),
        attempts: new Set(),
        purchases: new Set(),
      });
    const g = groups.get(key)!;
    g.counts[kind] = (g.counts[kind] ?? 0) + 1;
    const product = visitId + ':' + productId;
    const checkout = visitId + ':' + attempt;
    if (kind === 'detail') {
      g.views.add(visitId);
      g.products.add(product);
    }
    if (kind === 'add' && g.products.has(product)) g.adds.add(visitId);
    if (kind === 'checkout' && attempt) g.attempts.add(checkout);
    if (kind === 'purchase' && attempt && g.attempts.has(checkout))
      g.purchases.add(checkout);
  }
  return [...groups.values()].map(
    ({ market, currency, views, adds, attempts, purchases, counts }) => ({
      counts,
      market,
      currency,
      views: views.size,
      adds: adds.size,
      attempts: attempts.size,
      purchases: purchases.size,
      addRate: views.size ? adds.size / views.size : null,
      completionRate: attempts.size ? purchases.size / attempts.size : null,
    }),
  );
}
