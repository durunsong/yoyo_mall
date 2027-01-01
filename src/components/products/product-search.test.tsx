const mockPush = jest.fn();

afterEach(() => {
  sessionStorage.clear();
  mockPush.mockClear();
});

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

import { fireEvent, render, screen } from '@testing-library/react';
import { EmptyPicks, PromptProvider } from './search-prompts';
import ProductSearch from '@/components/products/product-search';

import { StorefrontContext } from '@/hooks/use-i18n';
import zh from '../../../public/locales/zh-CN/navigation.json';
import en from '../../../public/locales/en-US/navigation.json';

describe.each([
  { locale: 'zh-CN' as const, navigation: zh },
  { locale: 'en-US' as const, navigation: en },
])('ProductSearch $locale', ({ locale, navigation }) => {
  const search = () =>
    render(
      <StorefrontContext.Provider
        value={{ locale, dictionaries: { navigation } }}
      >
        <ProductSearch />
      </StorefrontContext.Provider>,
    );
  it('shows a single search icon on the submit button', () => {
    search();
    const form = screen.getByRole('search');
    const submit = screen.getByRole('button', { name: navigation.search });
    expect(form.querySelectorAll('svg')).toHaveLength(1);
    expect(submit.querySelector('svg')).toBeTruthy();
  });

  it('labels the hot list and keeps configured choices in order', () => {
    const onSearch = jest.fn();
    render(
      <StorefrontContext.Provider
        value={{ locale, dictionaries: { navigation } }}
      >
        <PromptProvider
          value={{
            placeholder: '',
            items: [
              { label: 'Headphones', href: '/products?search=headphones' },
              { label: 'Audio', href: '/products?category=audio' },
            ],
          }}
        >
          <ProductSearch onSearch={onSearch} />
        </PromptProvider>
      </StorefrontContext.Provider>,
    );
    const input = screen.getByRole('combobox');
    fireEvent.focus(input);
    const title = locale === 'zh-CN' ? '热门搜索' : 'Popular searches';
    expect(screen.getByRole('listbox', { name: title })).toBeTruthy();
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual([
      'Headphones',
      'Audio',
    ]);
    fireEvent.click(screen.getByRole('option', { name: 'Audio' }));
    expect(onSearch).toHaveBeenCalledWith('Audio');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('submits and clears a keyboard query', () => {
    const onSearch = jest.fn();
    render(
      <StorefrontContext.Provider
        value={{ locale, dictionaries: { navigation } }}
      >
        <ProductSearch onSearch={onSearch} />
      </StorefrontContext.Provider>,
    );
    fireEvent.change(screen.getByRole('combobox'), {
      target: { value: 'X-42' },
    });
    fireEvent.submit(screen.getByRole('search'));
    expect(onSearch).toHaveBeenCalledWith('X-42');
    fireEvent.click(
      screen.getByRole('button', { name: navigation.clearSearch }),
    );
    expect(onSearch).toHaveBeenLastCalledWith('');
  });
  it('keeps clear and submit controls separate when a query is entered', () => {
    search();

    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: '土豆' } });

    expect(
      screen.getByRole('button', { name: navigation.clearSearch }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: navigation.search }),
    ).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('clears the query without leaving a stale input value', () => {
    search();

    const input = screen.getByRole('combobox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '土豆' } });
    fireEvent.click(
      screen.getByRole('button', { name: navigation.clearSearch }),
    );

    expect(input.value).toBe('');
  });
});

it('provides a readable accessible name even when shopping keys are missing', () => {
  render(
    <StorefrontContext.Provider
      value={{ locale: 'zh-CN', dictionaries: { navigation: {} } }}
    >
      <ProductSearch />
    </StorefrontContext.Provider>,
  );
  expect(screen.getByRole('button', { name: '暂无内容' })).toBeTruthy();
});

it('keeps native input entered before React takes over the localized form', () => {
  const onSearch = jest.fn();
  const view = render(<ProductSearch onSearch={onSearch} />);
  const field = screen.getByRole('combobox') as HTMLInputElement;
  field.value = '书架'; // Native text can precede the first onChange listener.
  view.rerender(<ProductSearch onSearch={onSearch} placeholder="Search" />);
  const form = screen.getByRole('search');
  expect(form.getAttribute('action')).toBe('/en-US/products');
  fireEvent.submit(form);
  expect(onSearch).toHaveBeenCalledWith('书架');
});

it('distinguishes the completion from the typed prefix without splitting accessible names or aliases', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      items: [
        { label: 'Headphones', href: '/products/headphones' },
        { label: 'Studio Pro', href: '/products/studio' },
      ],
    }),
  });
  try {
    render(
      <StorefrontContext.Provider
        value={{ locale: 'en-US', dictionaries: { navigation: en } }}
      >
        <PromptProvider
          value={{ placeholder: '', suggestions: true, items: [] }}
        >
          <ProductSearch />
        </PromptProvider>
      </StorefrontContext.Provider>,
    );
    const input = screen.getByRole('combobox');
    fireEvent.input(input, { target: { value: 'head' } });
    await screen.findByRole('listbox', { name: 'Search suggestions' });
    const match = await screen.findByRole('option', { name: 'Headphones' });
    expect(match.querySelector('strong')?.textContent).toBe('phones');
    expect(screen.getByRole('option', { name: 'Studio Pro' }).textContent).toBe(
      'Studio Pro',
    );
    expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(true);
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.click(input);
    expect(screen.getByRole('listbox')).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
  } finally {
    global.fetch = originalFetch;
  }
});

it('opens recommendations on the first tap when the mobile search is mounted', () => {
  render(
    <StorefrontContext.Provider
      value={{ locale: 'en-US', dictionaries: { navigation: en } }}
    >
      <PromptProvider
        value={{
          placeholder: '',
          items: [{ label: 'Audio', href: '/products?category=audio' }],
        }}
      >
        <ProductSearch autoFocus />
      </PromptProvider>
    </StorefrontContext.Provider>,
  );
  expect(document.activeElement).toBe(screen.getByRole('combobox'));
  expect(screen.getByRole('option', { name: 'Audio' })).toBeTruthy();
});

it('replays a deduplicated recent search with the keyboard and clears history separately', () => {
  const mount = () =>
    render(
      <StorefrontContext.Provider
        value={{ locale: 'zh-CN', dictionaries: { navigation: zh } }}
      >
        <ProductSearch autoFocus />
      </StorefrontContext.Provider>,
    );
  const first = mount();
  const input = screen.getByRole('combobox');
  for (const value of ['耳机', 'Blue buds', ' blue buds ']) {
    fireEvent.input(input, { target: { value } });
    fireEvent.submit(screen.getByRole('search'));
  }
  first.unmount();
  mount();
  const next = screen.getByRole('combobox');
  expect(screen.getAllByRole('option').map(el => el.textContent)).toEqual([
    'blue buds',
    '耳机',
  ]);
  fireEvent.keyDown(next, { key: 'ArrowUp' });
  expect(next.getAttribute('aria-activedescendant')).toBe(
    screen.getByRole('option', { name: '耳机' }).id,
  );
  expect(fireEvent.keyDown(next, { key: 'Enter', isComposing: true })).toBe(
    true,
  );
  expect(fireEvent.keyDown(next, { key: 'Enter' })).toBe(false);
  expect(mockPush).toHaveBeenLastCalledWith(
    '/zh-CN/products?search=%E8%80%B3%E6%9C%BA',
  );
  fireEvent.click(next);
  fireEvent.click(screen.getByRole('button', { name: '清空最近搜索' }));
  expect(screen.queryByRole('listbox')).toBeNull();
});

it('offers a localized retry from a real keyword but not an unrelated query', () => {
  const picks = (query: string) => (
    <StorefrontContext.Provider
      value={{ locale: 'zh-CN', dictionaries: { navigation: zh } }}
    >
      <PromptProvider
        value={{
          placeholder: '',
          items: [{ label: '耳机', href: '/products?search=headphones' }],
        }}
      >
        <EmptyPicks title="推荐" query={query} />
      </PromptProvider>
    </StorefrontContext.Provider>
  );
  const view = render(picks('headphne'));
  expect(
    screen.getByRole('link', { name: /headphones/ }).getAttribute('href'),
  ).toBe('/zh-CN/products?search=headphones');
  view.rerender(picks('unrelated'));
  expect(screen.queryByText(/headphones/)).toBeNull();
  expect(
    screen.getByRole('link', { name: '全部商品' }).getAttribute('href'),
  ).toBe('/zh-CN/products');
});

it('appends scoped product previews after hot searches and navigates without submitting the form', async () => {
  const original = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      items: [
        {
          label: 'Studio headphones',
          href: '/products/p',
          product: { price: 500, currency: 'JPY', category: 'Audio' },
        },
      ],
    }),
  });
  try {
    const onSearch = jest.fn();
    render(
      <StorefrontContext.Provider
        value={{ locale: 'en-US', dictionaries: { navigation: en } }}
      >
        <PromptProvider
          value={{
            placeholder: '',
            suggestions: true,
            items: [{ label: 'Bags', href: '/products?search=bags' }],
          }}
        >
          <ProductSearch autoFocus onSearch={onSearch} />
        </PromptProvider>
      </StorefrontContext.Provider>,
    );
    await screen.findByText(/JPY\s*500/);
    expect(screen.getByText('Audio')).toBeTruthy();
    const field = screen.getByRole('combobox');
    fireEvent.keyDown(field, { key: 'ArrowUp' });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(mockPush).toHaveBeenCalledWith('/en-US/products/p');
    expect(onSearch).toHaveBeenCalledWith('Studio headphones');
    expect(screen.queryByRole('listbox')).toBeNull();
  } finally {
    global.fetch = original;
  }
});
