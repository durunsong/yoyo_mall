import { render, screen } from '@testing-library/react';
import { StorefrontContext } from '@/hooks/use-i18n';
import { DealsPageClient } from './deals-page-client';
import common from '../../../public/locales/en-US/common.json';
import home from '../../../public/locales/en-US/home.json';
import product from '../../../public/locales/en-US/product.json';

jest.mock('next/navigation', () => ({ useRouter: () => ({}) }));
jest.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }));

it('shows only real markdowns, largest percentage first, with a localized catalog link', () => {
  const items = [90, 100, 50].map(price => ({
    id: String(price),
    name: 'Item ' + price,
    slug: String(price),
    price,
    originalPrice: 100,
    currency: 'USD',
    images: [],
    rating: 0,
    reviews: 0,
    inStock: true,
    availableQuantity: 1,
    allowOutOfStock: false,
    tags: [],
  }));
  render(
    <StorefrontContext.Provider
      value={{ locale: 'en-US', dictionaries: { common, home, product } }}
    >
      <DealsPageClient
        initialProducts={items}
        locale="en-US"
        translations={{ common, product }}
      />
    </StorefrontContext.Provider>,
  );
  expect(screen.queryByText('Item 100')).toBeNull();
  expect(screen.getAllByText(/^Item /).map(el => el.textContent)).toEqual([
    'Item 50',
    'Item 90',
  ]);
  expect(
    screen.getByRole('link', { name: common.viewAll }).getAttribute('href'),
  ).toBe('/en-US/products');
});
