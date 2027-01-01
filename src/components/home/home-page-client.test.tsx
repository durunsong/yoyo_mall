import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { StorefrontContext } from '@/hooks/use-i18n';
import { StorefrontSpotlight } from './storefront-spotlight';
import { RecordProductView } from './recently-viewed';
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
        storefront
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

it('wraps carousel categories onto the next row so extra entries stay visible', () => {
  render(
    <StorefrontContext.Provider
      value={{ locale: 'en-US', dictionaries: { home, common } }}
    >
      <HomePageClient
        storefront
        blocks={[
          {
            id: 'categories',
            order: 1,
            enabled: true,
            type: 'category-nav',
            config: {
              title: 'Shop by category',
              displayType: 'carousel',
              showIcon: true,
              limit: 10,
            },
          },
        ]}
        sections={[]}
        catalog={[]}
        categoryOptions={{
          title: 'Shop by category',
          displayType: 'carousel',
          showIcon: true,
          limit: 10,
        }}
        categories={[
          'Menswear',
          'Furniture',
          'Phones',
          'Kitchen',
          'Womenswear',
          'Computers',
          'Shoes',
          'Audio',
          'Skincare',
          'Fitness',
        ].map((name, index) => ({
          name,
          id: String(index),
          slug: name.toLowerCase(),
          productCount: 1,
        }))}
      />
    </StorefrontContext.Provider>,
  );
  const nav = screen.getByRole('navigation', { name: 'Shop by category' });
  const row = screen.getByRole('link', { name: 'Fitness' }).parentElement;
  expect(within(nav).getAllByRole('link')).toHaveLength(10);
  expect(row?.className).toContain('flex-wrap');
  expect(row?.className).not.toContain('overflow-x-auto');
});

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

it('matches recent IDs to the current shelf, most recent first, and clears the history', () => {
  const detail = render(<RecordProductView productId="1" />);
  for (const id of ['0', 'missing', '1']) {
    detail.rerender(<RecordProductView productId={id} />);
  }
  detail.unmount();
  mount();
  const region = screen.getByRole('region', { name: 'Recently viewed' });
  const links = within(region).getAllByRole('link');
  expect([...new Set(links.map(link => link.getAttribute('href')))]).toEqual([
    '/en-US/products/Shoes',
    '/en-US/products/Headphones',
  ]);
  fireEvent.click(within(region).getByRole('button', { name: 'Clear' }));
  expect(screen.queryByRole('region', { name: 'Recently viewed' })).toBeNull();
});

it('does not show expired views or break browsing when storage is blocked', () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.now() - 86400001);
  render(<RecordProductView productId="1" />).unmount();
  clock.mockRestore();
  mount();
  expect(screen.queryByRole('region', { name: 'Recently viewed' })).toBeNull();
  const blocked = jest
    .spyOn(Storage.prototype, 'getItem')
    .mockImplementation(() => {
      throw new Error('blocked');
    });
  try {
    render(<RecordProductView productId="0" />).unmount();
    expect(screen.getByRole('link', { name: 'Sport' })).toBeTruthy();
  } finally {
    blocked.mockRestore();
  }
});

it('separates current discounts from new arrivals and links to localized deals', () => {
  render(
    <StorefrontContext.Provider
      value={{ locale: 'en-US', dictionaries: { home, common } }}
    >
      <HomePageClient
        storefront
        blocks={[]}
        sections={[]}
        categories={[]}
        catalog={[{ ...products[0], originalPrice: 200 }, products[1]]}
      />
    </StorefrontContext.Provider>,
  );
  const deals = screen.getByRole('region', { name: home.topDeals });
  expect(
    within(deals)
      .getByRole('link', { name: home.moreDeals })
      .getAttribute('href'),
  ).toBe('/en-US/deals');
  expect(deals.textContent).toContain('Headphones');
  expect(
    screen.getByRole('region', { name: home.newArrivals }).textContent,
  ).not.toContain('Headphones');
});
