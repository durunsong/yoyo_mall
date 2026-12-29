import { useCartStore } from '@/store/cart-store';
import type { CartItem } from '@/types';
import { addProductToServerCart } from './client';

type ServerLine = Pick<CartItem, 'id' | 'productId' | 'price' | 'quantity' | 'currency' | 'variantId'> & {
  product: { name: string; image?: string };
  variant?: { attributes?: CartItem['attributes'] };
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
  set({ owner, items: [], coupon: null, isOpen: false, syncStatus: owner || loading ? 'loading' : 'ready' });
  if (!owner) return;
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

async function readCart(session: number) {
  const id = ++readId;
  try {
    const response = await fetch('/api/cart', { cache: 'no-store' });
    const payload = await response.json();
    if (!response.ok || !payload?.success || !Array.isArray(payload.data?.items)) throw Error('Invalid cart');
    const items: CartItem[] = payload.data.items.map((line: ServerLine) => ({
      id: line.id, productId: line.productId, variantId: line.variantId ?? undefined,
      quantity: line.quantity, price: Number(line.price), currency: line.currency,
      name: line.product.name, image: line.product.image || '', attributes: line.variant?.attributes,
    }));
    if (session !== generation || id !== readId) return false;
    if (invalidated) return false;
    set({ items, syncStatus: pending > 1 ? 'syncing' : 'ready' });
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

export async function refreshCart() {
  const session = generation;
  if (!state().owner || pending) return false;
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
  if (!state().owner || state().syncStatus === 'error') return Promise.reject(Error('购物车尚未同步'));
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

export function addToCart(productId: string, quantity = 1, variantId?: string) {
  return enqueue(() => addProductToServerCart(productId, quantity, fetch, variantId));
}

export function changeCartLine(id: string, quantity: number) {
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
