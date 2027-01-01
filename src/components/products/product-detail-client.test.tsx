import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { addToCart } from '@/lib/cart/sync';
import { flyToCart } from '@/lib/cart/fly-to-cart';
import { defaultSystemSettings } from '@/lib/settings/system-settings';
import { ProductDetailClient } from './product-detail-client';

jest.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
jest.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }));
jest.mock('@/hooks/use-i18n', () => ({ useStaticTranslations: () => ({ locale: 'en-US', t: (key: string) => key }) }));
jest.mock('@/hooks/use-auth-modal', () => ({ useAuthModal: () => ({ openModal: jest.fn() }) }));
jest.mock('@/lib/cart/sync', () => ({ addToCart: jest.fn() }));
jest.mock('@/lib/cart/fly-to-cart', () => ({ flyToCart: jest.fn() }));
jest.mock('@/lib/performance', () => ({ reportShopping: jest.fn() }));
jest.mock('@/components/cart/delivery-estimate', () => ({ DeliveryEstimate: () => null }));
jest.mock('@/components/common/share-menu', () => ({ ShareMenu: () => null }));
jest.mock('./product-reviews', () => ({ ProductReviews: () => null }));

const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });

it('links to options before purchase, then adds the chosen quantity and variant with a flight', async () => {
  global.fetch = jest.fn(() => new Promise<Response>(() => {}));
  render(<ProductDetailClient
    product={{
      id: 'p1', slug: 'bag', name: 'Bag', sku: 'b', currency: 'USD', price: 10, comparePrice: null,
      trackInventory: true, allowOutOfStock: false, availableQuantity: 2, inStock: true, isLowStock: false,
      requiresVariant: true, variants: [{
        id: 'red', name: 'Red', sku: 'r', price: 15, comparePrice: null, availableQuantity: 2,
        isLowStock: false, inStock: true, imageId: null, attributes: [],
      }],
      category: { id: 'c', name: 'Bags', slug: 'bags' }, images: [], tags: [], inventory: null,
      description: null, shortDesc: null, reviews: [], averageRating: 0, reviewCount: 0,
    }}
    relatedProducts={[]} settings={defaultSystemSettings} shareUrl="" sessionUser={null}
    translations={{ product: { chooseVariant: 'Choose', increase: 'More', addToCart: 'Add' }, common: {} }}
  />);
  expect(screen.getByRole('link', { name: 'Choose' }).getAttribute('href')).toBe('#options');
  fireEvent.click(screen.getByRole('button', { name: /Red/ }));
  const more = screen.getByRole('button', { name: 'More' });
  fireEvent.click(more);
  expect(more.hasAttribute('disabled')).toBe(true);
  const add = screen.getByRole('button', { name: 'Add' });
  const input = screen.getByRole('spinbutton');
  expect(input).toHaveProperty('value', '2');
  fireEvent.change(input, { target: { value: '1' } });
  fireEvent.blur(input);
  expect(add.textContent).toContain('$15.00');
  fireEvent.change(input, { target: { value: '99' } });
  fireEvent.blur(input);
  expect(input).toHaveProperty('value', '2');
  expect(add.textContent).toContain('$30.00');
  fireEvent.click(add);
  await waitFor(() => expect(addToCart).toHaveBeenCalledWith('p1', 2, 'red'));
  expect(flyToCart).toHaveBeenCalledWith(add, expect.any(String));
});
