import { act, fireEvent, render, screen } from '@testing-library/react';
import { StorefrontContext } from '@/hooks/use-i18n';
import { StorefrontSpotlight } from './storefront-spotlight';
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

function mount(...heroes: { title: string; image: string; href: string }[]) {
  render(
    <StorefrontContext.Provider
      value={{ locale: 'en-US', dictionaries: { home, common } }}
    >
      <HomePageClient
        blocks={[
          {
            id: 'banner',
            order: 1,
            enabled: true,
            type: 'banner',
            config: { autoplay: false, interval: 5 },
          },
          {
            id: 'categories',
            order: 2,
            enabled: true,
            type: 'category-nav',
            config: {
              title: '',
              displayType: 'grid',
              showIcon: true,
              limit: 8,
            },
          },
          {
            id: 'shelf',
            order: 3,
            enabled: true,
            type: 'product-section',
            config: {
              title: '',
              subtitle: '',
              type: 'featured',
              layout: 'grid',
              columns: 4,
              showRating: true,
              showPrice: false,
              showDiscount: true,
              productIds: ['0', '1'],
              limit: 2,
            },
          },
        ]}
        sections={[
          {
            moduleId: 'shelf',
            type: 'featured',
            title: '',
            subtitle: '',
            layout: 'grid',
            columns: 4,
            showRating: true,
            showPrice: false,
            showDiscount: true,
            products,
          },
        ]}
        catalog={[]}
        heroes={heroes}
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
    new URL(heading.closest('section')!.querySelector('img')!.src).pathname,
  ).toBe('/Shoes.jpg');
  expect(
    screen.getByRole('link', { name: home.explore }).getAttribute('href'),
  ).toBe('/en-US/products/Shoes');
  const category = screen.getByRole('link', { name: 'Sport' });
  expect(category.parentElement?.className).toContain('sm:grid-cols-4');
  expect(category.getAttribute('href')).toBe('/en-US/categories/sport');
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

it('switches configured banners without exposing hidden shelf prices', () => {
  mount(
    { title: 'Winter', image: '/winter.jpg', href: '/winter' },
    { title: 'Spring', image: '/spring.jpg', href: '/spring' },
  );
  fireEvent.click(screen.getByRole('button', { name: 'Next banner' }));
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Spring');
  expect(
    screen.getByRole('link', { name: home.explore }).getAttribute('href'),
  ).toBe('/spring');
  expect(
    screen.getByRole('region', { name: home.curated }).textContent,
  ).not.toContain('120');
});

it('pauses timed banner changes on request and respects reduced motion', () => {
  jest.useFakeTimers();
  const matchMedia = window.matchMedia;
  const motion = { matches: true };
  window.matchMedia = jest.fn().mockReturnValue(motion);
  try {
    render(
      <StorefrontContext.Provider
        value={{ locale: 'en-US', dictionaries: { home } }}
      >
        <StorefrontSpotlight
          products={[]}
          autoplaySeconds={3}
          heroes={[
            { image: '/winter.jpg', title: 'Winter' },
            { image: '/spring.jpg', title: 'Spring' },
          ]}
        />
      </StorefrontContext.Provider>,
    );
    const step = () =>
      act(() => {
        jest.advanceTimersByTime(3000);
      });
    step();
    expect(screen.getByRole('heading').textContent).toBe('Winter');
    motion.matches = false;
    step();
    expect(screen.getByRole('heading').textContent).toBe('Spring');
    fireEvent.click(screen.getByRole('button', { name: home.pauseBanner }));
    step();
    expect(screen.getByRole('heading').textContent).toBe('Spring');
  } finally {
    window.matchMedia = matchMedia;
    jest.useRealTimers();
  }
});
