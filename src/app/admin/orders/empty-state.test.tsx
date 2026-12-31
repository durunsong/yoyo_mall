import { fireEvent, render, screen } from '@testing-library/react';
import OrdersPage from './page';

const mockPush = jest.fn();
const mockParams = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => mockParams,
}));
const original = global.fetch;
afterEach(() => {
  global.fetch = original;
});

it('clears the page, order status and local search but keeps unrelated URL parameters', async () => {
  mockParams.set('status', 'PENDING');
  mockParams.set('page', '2');
  mockParams.set('source', 'dashboard');
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      success: true,
      data: [],
      pagination: { totalPages: 1 },
    }),
  });
  render(<OrdersPage />);
  await screen.findByText('本页没有订单');
  const input = screen.getByPlaceholderText(/搜索订单号/);
  fireEvent.change(input, { target: { value: 'missing' } });
  expect(screen.getByText('本页没有匹配的订单')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '清空筛选' }));
  expect((input as HTMLInputElement).value).toBe('');
  expect(mockPush).toHaveBeenCalledWith('/admin/orders?source=dashboard');
});
