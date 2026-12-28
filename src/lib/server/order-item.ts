// Old rows may contain a stringified snapshot, or no longer have a live product.
export function historicalItem<
  T extends { productSnapshot: unknown; product: { name: string } | null },
>(item: T) {
  let snapshot = item.productSnapshot;
  if (typeof snapshot === 'string') {
    try {
      snapshot = JSON.parse(snapshot);
    } catch {
      snapshot = null;
    }
  }
  const name =
    snapshot &&
    typeof snapshot === 'object' &&
    'name' in snapshot &&
    typeof snapshot.name === 'string'
      ? snapshot.name.trim()
      : '';
  return {
    ...item,
    productSnapshot: snapshot,
    displayName: name || item.product?.name || null,
  };
}
