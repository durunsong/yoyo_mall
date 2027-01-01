import { fireEvent, render, screen } from '@testing-library/react';
import { StorefrontContext } from '@/hooks/use-i18n';
import HomeConfigPage from './page';

jest.mock('next/navigation', () => ({ useRouter: () => ({}) }));
jest.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'authenticated', data: null }),
}));

it('中文后台按预览响应显示英文商城词典和分类链接', async () => {
  const original = global.fetch;
  const preview = {
    locale: 'en-US',
    dictionaries: { home: { selectedCategories: 'Shop by category' } },
    data: {
      blocks: [{ id: 'nav', type: 'category-nav' }],
      sections: [],
      catalog: [],
      categories: [{ id: '1', slug: 'books', name: 'Books' }],
    },
  };
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, data: { modules: [] } }),
    })
    .mockResolvedValueOnce({ ok: true, json: async () => preview });
  try {
    render(
      <StorefrontContext.Provider
        value={{ locale: 'zh-CN', dictionaries: { common: { close: '关闭' } } }}
      >
        <HomeConfigPage />
      </StorefrontContext.Provider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: '预览首页' }));
    await screen.findByRole('dialog', { name: '首页预览' });
    expect(screen.getByRole('button', { name: '关闭' })).toBeTruthy();
    expect(screen.getByText('Shop by category')).toBeTruthy();
    expect(screen.getByText('Books').getAttribute('href')).toBe(
      '/en-US/categories/books',
    );
  } finally {
    global.fetch = original;
  }
});
