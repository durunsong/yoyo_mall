import { z } from 'zod';

const frozenVariant = z.object({
  id: z.string().optional().catch(undefined),
  name: z.string().refine(value => value.trim().length > 0),
  sku: z.string().optional().catch(undefined),
  attributes: z
    .array(z.object({ name: z.string(), value: z.string() }))
    .optional()
    .catch(undefined),
});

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
  const variant =
    snapshot && typeof snapshot === 'object' && 'variant' in snapshot
      ? snapshot.variant
      : undefined;
  const frozen = frozenVariant.safeParse(variant);
  return {
    ...item,
    ...(frozen.success ? { variant: frozen.data } : {}),
    productSnapshot: snapshot,
    displayName: name || item.product?.name || null,
  };
}
