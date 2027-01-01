import { fireEvent, render, screen, within } from '@testing-library/react';
import { StorefrontContext } from '@/hooks/use-i18n';
import { submittedSearch } from '@/lib/products/search-tracking';
import common from '../../../public/locales/en-US/common.json';
import product from '../../../public/locales/en-US/product.json';
import { ProductsPageClient } from './product-list-client';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () =>
    new URLSearchParams('search=bag&sortBy=name&sortOrder=asc&page=2&limit=1'),
}));
jest.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }));
jest.mock('@/lib/products/search-tracking', () => ({
  completedSearch: jest.fn(),
  submittedSearch: jest.fn(),
}));

function renderList() {
  render(
    <StorefrontContext.Provider
      value={{ locale: 'en-US', dictionaries: { common, product } }}
    >
      <ProductsPageClient
        status="ready"
        initialProducts={[
          {
            id: '1',
            slug: 'bag',
            name: 'Travel bag',
            price: 42,
            currency: 'USD',
            images: [],
            rating: 0,
            reviews: 0,
            inStock: true,
            availableQuantity: 1,
            allowOutOfStock: false,
            tags: [],
          },
        ]}
        initialPagination={{
          page: 2,
          limit: 1,
          total: 3,
          totalPages: 3,
          hasNext: true,
          hasPrev: true,
        }}
        categories={[
          { id: '1', name: 'Travel', slug: 'travel', productCount: 3 },
        ]}
        initialQuery={{
          category: 'travel',
          search: 'bag',
          sortBy: 'name',
          sortOrder: 'asc',
          page: 2,
          limit: 1,
        }}
        translations={product}
      />
    </StorefrontContext.Provider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
});

it('keeps the form in the sheet and applies a tracked query within the current category', () => {
  renderList();
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByRole('spinbutton')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
  const sheet = within(screen.getByRole('dialog', { name: 'Filter' }));
  fireEvent.change(sheet.getByRole('textbox'), {
    target: { value: ' blue bag ' },
  });
  fireEvent.change(sheet.getByLabelText('Min Price'), {
    target: { value: '0' },
  });
  fireEvent.change(sheet.getByLabelText('Max Price'), {
    target: { value: '50.25' },
  });
  fireEvent.click(sheet.getByRole('checkbox'));
  fireEvent.click(sheet.getByRole('button', { name: 'Apply filters' }));
  const href =
    '/en-US/products?search=blue+bag&category=travel&minPrice=0&maxPrice=50.25&inStock=1&sortBy=name&sortOrder=asc&limit=1';
  expect(mockPush).toHaveBeenCalledWith(href);
  expect(submittedSearch).toHaveBeenCalledWith('blue bag', href);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('clears only the displayed search and resets pagination, while reset clears everything', () => {
  renderList();
  expect(screen.getByText('bag')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
  expect(mockPush).toHaveBeenCalledWith(
    '/en-US/products?category=travel&sortBy=name&sortOrder=asc&limit=1',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
  expect(mockPush).toHaveBeenLastCalledWith('/en-US/products');
});

it('keeps the category in pagination links and removes it when switching to All', () => {
  renderList();
  expect(screen.getByRole('link', { name: '3' }).getAttribute('href')).toBe(
    '/en-US/products?search=bag&category=travel&sortBy=name&sortOrder=asc&page=3&limit=1',
  );
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'All' }), { button: 0 });
  expect(mockPush).toHaveBeenCalledWith(
    '/en-US/products?search=bag&sortBy=name&sortOrder=asc&limit=1',
  );
});

it('removes the current sort without losing the search or category', () => {
  renderList();
  expect(
    screen.getByRole('combobox', { name: 'Sort by' }).textContent,
  ).toContain('Name A–Z');
  fireEvent.click(screen.getByRole('button', { name: 'Name A–Z' }));
  expect(mockPush).toHaveBeenCalledWith(
    '/en-US/products?search=bag&category=travel&limit=1',
  );
});

it('discards unapplied edits when closing the sheet', () => {
  renderList();
  const trigger = screen.getByRole('button', { name: 'Filter' });
  fireEvent.click(trigger);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'new' } });
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  fireEvent.click(trigger);
  expect(screen.getByDisplayValue('bag')).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();
});

it('sets a quick price ceiling and prevents submitting a reversed range', () => {
  renderList();
  fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
  const sheet = within(screen.getByRole('dialog'));
  fireEvent.click(sheet.getByRole('button', { name: '≤ 50' }));
  expect((sheet.getByLabelText('Max Price') as HTMLInputElement).value).toBe(
    '50',
  );
  fireEvent.change(sheet.getByLabelText('Min Price'), {
    target: { value: '51' },
  });
  fireEvent.click(sheet.getByRole('button', { name: 'Apply filters' }));
  expect(mockPush).not.toHaveBeenCalled();
  expect(sheet.getByRole('alert').textContent).toMatch(/maximum/i);
});

it('opens desktop filters without blocking the catalog and highlights the selected ceiling', () => {
  const original = window.matchMedia;
  window.matchMedia = jest.fn().mockImplementation(query => ({
    matches: query.includes('min-width'),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  }));
  try {
    renderList();
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
    const panel = within(screen.getByRole('dialog', { name: 'Filter' }));
    expect(screen.getByRole('tab', { name: 'Travel' })).toBeTruthy();
    const quick = panel.getByRole('button', { name: '≤ 100' });
    fireEvent.click(quick);
    expect(quick.getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(panel.getByLabelText('Max Price'), { target: { value: '90' } });
    expect(quick.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(panel.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
  } finally {
    window.matchMedia = original;
  }
});

it('only offers category scrolling when needed, without changing the selected category', () => {
  renderList();
  const strip = screen.getByRole('tablist');
  const next = () => screen.queryByRole('button', { name: 'More categories' });
  expect(next()).toBeNull();
  Object.defineProperties(strip, {
    clientWidth: { value: 240 },
    scrollWidth: { value: 560 },
    scrollBy: { value: jest.fn() },
  });
  Object.defineProperty(strip.parentElement, 'clientWidth', { value: 320, configurable: true });
  fireEvent.scroll(strip);
  fireEvent.click(next()!);
  expect(strip.scrollBy).toHaveBeenCalledWith(expect.objectContaining({ left: expect.any(Number) }));
  expect(strip.scrollBy).toHaveBeenCalledTimes(1);
  strip.scrollLeft = 320;
  fireEvent.scroll(strip);
  expect(next()?.hasAttribute('disabled') ?? true).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Previous categories' }));
  expect(strip.scrollBy).toHaveBeenCalledTimes(2);
  expect(mockPush).not.toHaveBeenCalled();
  Object.defineProperty(strip.parentElement, 'clientWidth', { value: 600 });
  fireEvent.scroll(strip);
  expect(next()).toBeNull();
});
