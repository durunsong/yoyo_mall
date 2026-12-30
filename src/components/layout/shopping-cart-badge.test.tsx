import { render, screen } from '@testing-library/react';
import ShoppingCartBadge from './shopping-cart-badge';
import { CountBadge } from '@/components/ui/count-badge';

it('anchors the count to the icon rather than the variable button hit area', () => {
  const { rerender } = render(<ShoppingCartBadge count={4} />);
  const badge = screen.getByRole('img', { name: '4' });
  expect(badge.parentElement?.tagName).toBe('SPAN');
  expect(badge.parentElement?.querySelector('svg')).toBeTruthy();
  rerender(<CountBadge inline count={4} />);
  expect(screen.getByText('4').classList.contains('absolute')).toBe(false);
});

it('hides zero and keeps an accessible full count when the visual label is capped', () => {
  const { rerender } = render(<ShoppingCartBadge count={0} />);
  expect(screen.queryByText('0')).toBeNull();
  rerender(<ShoppingCartBadge count={42} />);
  expect(screen.getByRole('img', { name: '42' }).textContent).toBe('42');
  rerender(<ShoppingCartBadge count={123} />);
  expect(screen.getByText('99+').getAttribute('aria-label')).toBe('123');
});
