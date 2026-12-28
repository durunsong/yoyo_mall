import { cartStatusFor, useCartStore } from './cart-store';

describe('cart store', () => {
  beforeEach(() => {
    useCartStore.getState().clearCart();
    useCartStore.getState().closeCart();
  });

  it('merges matching products and derives item count and subtotal', () => {
    const store = useCartStore.getState();

    store.addItem({
      productId: 'product-1',
      name: '产品一',
      price: 12.5,
      image: '/product.png',
      quantity: 2,
    });
    store.addItem({
      productId: 'product-1',
      name: '产品一',
      price: 12.5,
      image: '/product.png',
      quantity: 1,
    });

    const state = useCartStore.getState();
    expect(state.items).toHaveLength(1);
    expect(state.items[0].quantity).toBe(3);
    expect(state.items.reduce((total, item) => total + item.quantity, 0)).toBe(3);
    expect(state.items.reduce((total, item) => total + item.price * item.quantity, 0)).toBe(37.5);
  });

  it('opens and closes the cart drawer', () => {
    useCartStore.getState().openCart();
    expect(useCartStore.getState().isOpen).toBe(true);

    useCartStore.getState().closeCart();
    expect(useCartStore.getState().isOpen).toBe(false);
  });
});

it('keeps variants apart and hides a prior session while a new one loads', () => {
  const store = useCartStore.getState();
  store.clearCart();
  for (const variantId of ['red', 'blue']) {
    store.addItem({ productId: 'product', name: 'A', image: '', price: 10, quantity: 1, variantId });
  }
  expect(useCartStore.getState().items).toHaveLength(2);
  useCartStore.setState({ owner: 'a', syncStatus: 'ready' });
  expect(cartStatusFor('b')).toBe('loading');
  expect(cartStatusFor('a')).toBe('ready');
});
