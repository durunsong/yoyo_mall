import { z } from 'zod';
import type { CartItem } from '@/types';

export const draftSchema = z.object({
  batchId: z.string().uuid(),
  items: z.array(
    z.object({
      productId: z.string().min(1),
      variantId: z.string().min(1).optional(),
      quantity: z.number().int().min(1).max(100),
    }),
  ),
});
export type Draft = z.infer<typeof draftSchema>;
export type GuestRow = CartItem & { available: number; current: number };
export type Review = { batchId: string; version: string; items: GuestRow[] };
export const guestKey = 'yoyo:guest';
const key = (owner: string | null) =>
  owner ? `${guestKey}:${owner}` : guestKey;
export const lineKey = (row: Draft['items'][number]) =>
  JSON.stringify([row.productId, row.variantId ?? null]);

export function loadDraft(owner: string | null) {
  let data: string | null;
  try {
    data = localStorage.getItem(key(owner));
  } catch {
    return null;
  } // Account carts must keep working when browser storage is disabled.
  return data ? draftSchema.parse(JSON.parse(data)) : null;
}
export function saveDraft(owner: string | null, items: Draft['items']) {
  const draft = draftSchema.parse({ batchId: crypto.randomUUID(), items });
  if (items.length) localStorage.setItem(key(owner), JSON.stringify(draft));
  else localStorage.removeItem(key(owner));
  return draft;
}

// Move the anonymous batch before the first network call. Keep an older unresolved
// batch separate until we know if the server already applied it.
export function claimDraft(owner: string) {
  const pending = loadDraft(owner);
  const guest = loadDraft(null);
  if (guest) {
    localStorage.setItem(
      pending ? `${key(owner)}:${guest.batchId}` : key(owner),
      JSON.stringify(guest),
    );
    localStorage.removeItem(guestKey);
  }
  return pending ?? guest;
}
export function finishDraft(owner: string, batchId: string) {
  if (loadDraft(owner)?.batchId !== batchId) return;
  localStorage.removeItem(key(owner));
  const next = Object.keys(localStorage).find(k =>
    k.startsWith(key(owner) + ':'),
  );
  if (next) {
    localStorage.setItem(key(owner), localStorage.getItem(next)!);
    localStorage.removeItem(next);
  }
}

export async function inspectDraft(
  draft: Draft,
  preview: boolean,
  confirmation?: string,
): Promise<Review | null> {
  const response = await fetch('/api/cart/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...draft, preview, confirmation }),
  });
  if (!response.ok) throw Error('Cart sync unavailable');
  const result = await response.json();
  if (!preview && result.state === 'merged' && result.batchId === draft.batchId)
    return null;
  if (result.state !== 'review' || !Array.isArray(result.items))
    throw Error('Invalid review');
  return {
    batchId: draft.batchId,
    version: result.version,
    items: result.items.map((row: GuestRow) => ({
      ...row,
      variantId: row.variantId ?? undefined,
      id: lineKey(row),
    })),
  };
}
