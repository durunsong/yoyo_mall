import { render, screen } from '@testing-library/react';
import { CountBadge } from './count-badge';

it('keeps the count inside the icon box so neighboring header actions stay clear', () => {
  render(
    <CountBadge count={3}>
      <svg data-testid="cart-icon" />
    </CountBadge>,
  );
  const badge = screen.getByRole('img', { name: '3' });
  expect(badge.className).not.toMatch(/-right-3|-top-3/);
  expect(badge.className).toMatch(/-right-1/);
  expect(badge.className).toMatch(/-top-1/);
});
