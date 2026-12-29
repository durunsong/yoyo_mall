import { fireEvent, render, screen } from '@testing-library/react';
import { StorefrontContext } from '@/hooks/use-i18n';
import { HomePageClient } from './home-page-client';
import home from '../../../public/locales/en-US/home.json';
import common from '../../../public/locales/en-US/common.json';

jest.mock('next/navigation', () => ({ useRouter: () => ({}) }));
jest.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }));

const products = ['Headphones', 'Shoes'].map((name, index) => ({
  name,
  id: String(index),
  slug: name,
  price: 120,
  currency: 'USD',
  image: `/${name}.jpg`,
  images: [],
  rating: 0,
  reviews: 0,
  inStock: true,
  availableQuantity: 2,
  allowOutOfStock: false,
  tags: [],
}));

function mount(hero?: { title: string; image: string; href: string }) {
  render(
    <StorefrontContext.Provider
      value={{ locale: 'en-US', dictionaries: { home, common } }}
    >
      <HomePageClient
        featured={products}
        catalog={[]}
        hero={hero}
        categories={[
          { name: 'Sport', id: 'a&b', slug: 'sport', productCount: 1 },
        ]}
      />
    </StorefrontContext.Provider>,
  );
}

it('keeps manual previews in sync and puts category links ahead of the shelf', () => {
  mount();
  fireEvent.click(screen.getByRole('button', { name: 'Next product' }));
  const heading = screen.getByRole('heading', { level: 1 });
  expect(heading.textContent).toBe('Shoes');
  expect(
    heading.closest('section')?.querySelector('img')?.getAttribute('src'),
  ).toBe('/Shoes.jpg');
  expect(
    screen.getByRole('link', { name: home.explore }).getAttribute('href'),
  ).toBe('/products/1');
  const category = screen.getByRole('link', { name: 'Sport' });
  expect(category.getAttribute('href')).toBe('/products?category=a%26b');
  expect(
    category.compareDocumentPosition(
      screen.getByRole('region', { name: home.curated }),
    ) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});

it('does not rotate or replace a published banner when its image fails', () => {
  mount({ title: 'Winter', image: '/winter.jpg', href: '/deals' });
  fireEvent.error(screen.getByAltText('Winter'));
  expect(screen.getByText(home.imageUnavailable)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Next product' })).toBeNull();
  expect(
    screen.getByRole('link', { name: home.explore }).getAttribute('href'),
  ).toBe('/deals');
});
