import { fireEvent, render, screen } from '@testing-library/react';
import ProductsPage from './page';

jest.mock('next/navigation', () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));
const original = global.fetch;
afterEach(() => {
  global.fetch = original;
});

it('guides a new catalog through the required category before adding a product', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ success: true, data: [] }),
  });
  render(<ProductsPage />);
  await screen.findByText('暂无商品');
  fireEvent.click(screen.getByRole('button', { name: '创建首个分类' }));
  expect(screen.getByRole('dialog', { name: '新增分类' })).toBeTruthy();
  expect(global.fetch).toHaveBeenCalledTimes(2);
});
