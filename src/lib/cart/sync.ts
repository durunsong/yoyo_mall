import { reportShopping } from '@/lib/performance';
import { claimDraft, finishDraft, guestKey, inspectDraft, lineKey, loadDraft, saveDraft, type Draft } from './guest';
import { useCartStore } from '@/store/cart-store';
import type { CartItem } from '@/types';
import { addProductToServerCart } from './client';

type ServerLine = Pick<CartItem, 'id' | 'productId' | 'price' | 'quantity' | 'currency' | 'variantId'> & {
  product: { name: string; image?: string };
  variant?: { name?: string; sku?: string; attributes?: CartItem['attributes'] };
};

const state = useCartStore.getState;
const set = useCartStore.setState;
let generation = 0;
let readId = 0;
let queue = Promise.resolve();
let pending = 0;
let invalidated = false;
let channel: BroadcastChannel | undefined;

export function connectCart(owner: string | null, loading: boolean) {
  const session = ++generation;
  queue = Promise.resolve();
  pending = 0;
  invalidated = false;
  set({ owner, review: undefined, items: [], coupon: null, isOpen: false, syncStatus: owner || loading ? 'loading' : 'ready' });
  if (loading) return;
  if (!owner) {
    const restore = () => { void refreshCart(); };
    const changed = (event: StorageEvent) => { if (event.key === guestKey) restore(); };
    window.addEventListener('storage', changed);
    restore();
    return () => {
      if (generation === session) generation++;
      window.removeEventListener('storage', changed);
    };
  }
  const refresh = () => {
    if (!pending) void refreshCart();
    else invalidated = true;
  };
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel('cart-changed');
    channel.onmessage = refresh;
  }
  window.addEventListener('focus', refresh);
  refresh();
  return () => {
    if (generation === session) generation++;
    window.removeEventListener('focus', refresh);
    channel?.close();
    channel = undefined;
  };
}

async function readCart(session: number, confirmation?: string) {
  const id = ++readId;
  try {
    const owner = state().owner;
    if (!owner) {
      const draft = loadDraft(null);
      const review = draft && await inspectDraft(draft, true);
      if (session !== generation || id !== readId) return false;
      set({ items: review?.items ?? [], syncStatus: 'ready' });
      return true;
    }
    let draft = claimDraft(owner);
    while (draft) {
      const review = await inspectDraft(draft, false, confirmation);
      if (session !== generation || id !== readId) return false;
      if (review) {
        set({ review, syncStatus: 'review' });
        return false;
      }
      finishDraft(owner, draft.batchId);
      draft = loadDraft(owner);
      confirmation = undefined;
    }
    const response = await fetch('/api/cart', { cache: 'no-store' });
    const payload = await response.json();
    if (!response.ok || !payload?.success || !Array.isArray(payload.data?.items)) throw Error('Invalid cart');
    const items: CartItem[] = payload.data.items.map((line: ServerLine) => ({
      id: line.id, productId: line.productId, variantId: line.variantId ?? undefined,
      quantity: line.quantity, price: Number(line.price), currency: line.currency,
      name: line.variant ? `${line.product.name} · ${line.variant.name} (${line.variant.sku})` : line.product.name, image: line.product.image || '', attributes: line.variant?.attributes,
    }));
    if (session !== generation || id !== readId) return false;
    if (invalidated) return false;
    set({ items, review: undefined, syncStatus: pending > 1 ? 'syncing' : 'ready' });
    return true;
  } catch {
    if (session === generation && id === readId) set({ syncStatus: 'error' });
    return false;
  }
}

// Same-origin tabs use one lock for mutations and the checkout read/submit pair.
// On older browsers the server quantity precondition and the final reread still apply.
export async function withCartLock<T>(action: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request('yoyo-cart', action) : action();
}

export async function refreshAfterPurchase() {
  channel?.postMessage('refresh');
  await refreshCart();
}

export async function refreshCart() {
  const session = generation;
  if (pending) { invalidated = true; return false; }
  set({ syncStatus: state().items.length ? 'syncing' : 'loading' });
  return withCartLock(() => session === generation && !pending ? readCart(session) : Promise.resolve(false));
}

export async function verifyCheckoutCart(owner: string, items: CartItem[]) {
  if (pending || owner !== state().owner || !items.length || !(await readCart(generation))) return false;
  const latest = state();
  return owner === latest.owner && latest.syncStatus === 'ready' && latest.items.length === items.length &&
    items.every(item => latest.items.some(line => line.id === item.id && line.quantity === item.quantity &&
      line.price === item.price && line.currency === item.currency && line.variantId === item.variantId));
}

// Each write is followed by an authoritative read, even if the response was lost.
// Never replay a POST: the server may already have incremented the line.
function enqueue(write: () => Promise<unknown>) {
  const session = generation;
  if (!state().owner || state().syncStatus === 'error' || state().review) return Promise.reject(Error('购物车尚未同步'));
  readId++;
  pending++;
  set({ syncStatus: 'syncing' });
  const task = queue.then(() => withCartLock(async () => {
    if (generation !== session || state().syncStatus === 'error') throw Error('购物车尚未同步');
    try {
      if (navigator.locks) channel?.postMessage('changing');
      await write();
    } finally {
      if (generation === session) {
        if (!navigator.locks) channel?.postMessage('refresh');
        do {
          invalidated = false;
          await readCart(session);
        } while (generation === session && invalidated);
      }
    }
    if (generation !== session) throw Error('登录状态已改变');
  })).finally(() => {
    if (generation === session) pending--;
  });
  queue = task.catch(() => undefined);
  return task;
}

export function respondToDraft(action: 'confirm' | 'discard' | 'adjust', index?: number, quantity?: number) {
  const session = generation;
  const { owner, review } = state();
  if (!owner || !review || state().syncStatus !== 'review') return;
  set({ syncStatus: 'syncing' });
  return withCartLock(async () => {
    if (session !== generation) return;
    try {
      const draft = loadDraft(owner);
      if (draft?.batchId === review.batchId) {
        if (action === 'discard') finishDraft(owner, draft.batchId);
        if (action === 'adjust' && index !== undefined && quantity !== undefined) {
          draft.items[index].quantity = quantity;
          const items = draft.items.filter(row => row.quantity > 0);
          if (items.length) saveDraft(owner, items);
          else finishDraft(owner, draft.batchId);
        }
      }
      await readCart(session, action === 'confirm' ? review.version : undefined);
      channel?.postMessage('refresh');
    } catch { if (session === generation) set({ syncStatus: 'error' }); }
  });
}

function changeGuest(update: (items: Draft['items']) => void) {
  const session = generation;
  return withCartLock(async () => {
    if (session !== generation || state().owner || state().syncStatus !== 'ready') throw Error('Cart not ready');
    const items = loadDraft(null)?.items ?? [];
    update(items);
    saveDraft(null, items);
    if (!await readCart(session)) throw Error('Cart not refreshed');
  });
}

export async function addToCart(productId: string, quantity = 1, variantId?: string) {
  await writeAddition(productId, quantity, variantId);
  const item = state().items.find(row => lineKey(row) === lineKey({ productId, variantId, quantity }));
  if (item?.currency) reportShopping('add', item.currency, productId, variantId);
}

function writeAddition(productId: string, quantity = 1, variantId?: string) {
  if (!state().owner) return changeGuest(items => {
    const row = { productId, variantId, quantity };
    const match = items.find(item => lineKey(row) === lineKey(item));
    if (match) match.quantity += quantity;
    else items.push(row);
  });
  return enqueue(() => addProductToServerCart(productId, quantity, fetch, variantId));
}

export function removeCartLines(lines: Pick<CartItem, 'id' | 'quantity'>[]) {
  const expected = new Map(lines.map(line => [line.id, line.quantity]));
  if (!lines.length || expected.size !== lines.length || state().syncStatus !== 'ready') {
    return Promise.reject(Error('Invalid cart selection'));
  }
  if (!state().owner) return changeGuest(items => {
    const kept = items.filter(row => expected.get(lineKey(row)) !== row.quantity);
    if (items.length - kept.length !== expected.size) throw Error('Cart changed');
    items.splice(0, items.length, ...kept);
  });
  return enqueue(async () => {
    const items = lines.map(({ id, quantity }) => ({ id, quantity }));
    const response = await fetch('/api/cart/remove', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    if (!response.ok || !(await response.json()).success) throw Error('Cart changed');
  });
}

export function changeCartLine(id: string, quantity: number) {
  if (!state().owner) return changeGuest(items => {
    const index = items.findIndex(row => lineKey(row) === id);
    if (index < 0) throw Error('Cart changed');
    if (quantity) items[index].quantity = quantity;
    else items.splice(index, 1);
  });
  return enqueue(async () => {
    const item = state().items.find(row => row.id === id);
    if (!item) throw Error('购物车已变化');
    const response = await fetch(`/api/cart/${encodeURIComponent(id)}`, {
      method: quantity === 0 ? 'DELETE' : 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-cart-quantity': String(item.quantity) },
      body: quantity === 0 ? undefined : JSON.stringify({ quantity }),
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw Error(result.message || '购物车更新失败');
  });
}
