jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
  }),
}));

import { fireEvent, render, screen } from '@testing-library/react';
import { PromptProvider } from './search-prompts';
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
    const input = screen.getByRole('textbox');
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
    fireEvent.change(screen.getByRole('textbox'), {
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

    const input = screen.getByRole('textbox');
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

    const input = screen.getByRole('textbox') as HTMLInputElement;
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
  const field = screen.getByRole('textbox') as HTMLInputElement;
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
    const input = screen.getByRole('textbox');
    fireEvent.input(input, { target: { value: 'head' } });
    await screen.findByRole('listbox', { name: 'Search suggestions' });
    const match = screen.getByRole('option', { name: 'Headphones' });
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
  expect(document.activeElement).toBe(screen.getByRole('textbox'));
  expect(screen.getByRole('option', { name: 'Audio' })).toBeTruthy();
});
