import { render, screen } from '@testing-library/react';
import ShoppingCartBadge from './shopping-cart-badge';

it('hides zero and keeps an accessible full count when the visual label is capped', () => {
  const { rerender } = render(<ShoppingCartBadge count={0} />);
  expect(screen.queryByText('0')).toBeNull();
  rerender(<ShoppingCartBadge count={42} />);
  expect(screen.getByRole('img', { name: '42' }).textContent).toBe('42');
  rerender(<ShoppingCartBadge count={123} />);
  expect(screen.getByText('99+').getAttribute('aria-label')).toBe('123');
});
