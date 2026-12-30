jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
  }),
}));

import { fireEvent, render, screen } from '@testing-library/react';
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
  it('submits and clears a keyboard query', () => {
    const onSearch = jest.fn();
    render(<StorefrontContext.Provider value={{ locale, dictionaries: { navigation } }}><ProductSearch onSearch={onSearch} /></StorefrontContext.Provider>);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'X-42' } });
    fireEvent.submit(screen.getByRole('search'));
    expect(onSearch).toHaveBeenCalledWith('X-42');
    fireEvent.click(screen.getByRole('button', { name: navigation.clearSearch }));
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
