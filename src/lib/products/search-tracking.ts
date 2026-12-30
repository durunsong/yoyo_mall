'use client';
import { shoppingAllowed, shoppingDimensions } from '../performance';
import { publicTerm } from './search-outcomes';
import type { ProductListQuery } from '../server/products';
function allowed() {
  try {
    return (
      shoppingAllowed() && sessionStorage.getItem('search-opt-in') === 'yes'
    );
  } catch {
    return false;
  }
}
let pending: { term: string; action: string; expires: number } | undefined;
export function submittedSearch(value: string, href: string) {
  pending = undefined;
  try {
    const term = publicTerm(value);
    if (!term || !allowed()) return;
    pending = {
      term,
      action: crypto.randomUUID(),
      expires: Date.now() + 30000,
    };
    if (href === location.pathname + location.search)
      window.dispatchEvent(new Event('search-submitted'));
  } catch {
    /* Optional analytics never changes navigation. */
  }
}
async function send(data: unknown) {
  try {
    if (!allowed()) return false;
    const response = await fetch('/api/shopping-events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(4000),
      keepalive: true,
      body: JSON.stringify(data),
    });
    return response.ok;
  } catch {
    return false;
  }
}
export function completedSearch(
  query: ProductListQuery,
  ready: boolean,
  hits: number,
  shown: string[],
) {
  const {
    search,
    page,
    category,
    limit,
    minPrice,
    maxPrice,
    inStock,
    sortBy,
    sortOrder,
  } = query;
  if (!pending || pending.term !== publicTerm(search ?? '') || page !== 1)
    return;
  const { action, term, expires } = pending;
  pending = undefined;
  if (!ready || !allowed() || expires < Date.now()) return;
  const stored = send({
    kind: 'search',
    ...shoppingDimensions(),
    locale: document.documentElement.lang,
    term,
    action,
    hits,
    shown,
    filters: {
      category,
      limit,
      minPrice,
      maxPrice,
      inStock,
      sortBy,
      sortOrder,
    },
  });
  return (productId: string) => {
    void stored
      .then(ok => {
        if (ok && shoppingAllowed())
          return send({
            kind: 'result-click',
            search: action,
            action: crypto.randomUUID(),
            productId,
          });
      })
      .catch(() => undefined);
  };
}
