import { fireEvent, render, screen, within } from '@testing-library/react';
import ProductsPage from './page';

jest.mock('next/navigation', () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

it('商品列表重试只替换表格，保留分类、搜索条件和同一个输入框', async () => {
  const empty = { ok: true, json: async () => ({ success: true, data: [] }) };
  let finish!: (response: typeof empty) => void;
  const retry = new Promise(resolve => {
    finish = resolve;
  });
  global.fetch = jest
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(empty)
    .mockReturnValueOnce(retry);
  jest.spyOn(console, 'error').mockImplementationOnce(() => {});
  const { container } = render(<ProductsPage />);
  const alert = await screen.findByRole('alert');
  const search = screen.getByPlaceholderText(/搜索商品名称/);
  fireEvent.change(search, { target: { value: 'shirt' } });
  fireEvent.click(within(alert).getByRole('button'));
  expect(screen.getByDisplayValue('shirt')).toBe(search);
  expect(screen.getByText('分类管理')).toBeTruthy();
  expect(
    container.querySelector('[role="status"] .skeleton-wave'),
  ).toBeTruthy();
  finish(empty);
  await screen.findByText('没有符合当前条件的商品');
  expect(screen.getByDisplayValue('shirt')).toBe(search);
  expect(container.querySelector('.skeleton-wave')).toBeNull();
});

it('limits select-all to this page, drops filtered selections and disables nonempty categories', async () => {
  const products = Array.from({ length: 11 }, (_, i) => ({
    id: 'item' + i, name: 'product-' + i, sku: 'SKU' + i, editor: { variants: [] }, status: 'DRAFT',
  }));
  const categories = [
    { id: 'a', name: 'Parent', slug: 'a', children: [{ id: 'b', name: 'Child', slug: 'b' }] },
    { id: 'b', name: 'Child', slug: 'b', parentId: 'a', _count: { products: 1 } },
    { id: 'c', name: 'Empty', slug: 'c', _count: { products: 0 } },
  ];
  global.fetch = jest.fn(async url => ({
    ok: true, json: async () => ({ success: true, data: url.includes('categories') ? categories : products }),
  })) as jest.Mock;
  render(<ProductsPage />);
  await screen.findByText('product-0');
  expect(screen.getByLabelText('选择分类 Parent')).toHaveProperty('disabled', true);
  expect(screen.getByLabelText('选择分类 Child')).toHaveProperty('disabled', true);
  expect(screen.getByLabelText('选择分类 Empty')).toHaveProperty('disabled', false);
  fireEvent.click(screen.getByLabelText('全选本页商品'));
  expect(screen.getAllByRole('checkbox', { name: /^选择商品 /, checked: true })).toHaveLength(10);
  expect(screen.getByText('10')).toBeTruthy();
  fireEvent.change(screen.getByPlaceholderText(/搜索商品名称/), { target: { value: 'product-0' } });
  expect(screen.queryAllByRole('checkbox', { name: /^选择商品 /, checked: true })).toHaveLength(0);
});
