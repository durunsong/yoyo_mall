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
