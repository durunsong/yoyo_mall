import { render, screen } from '@testing-library/react';
import { CountBadge } from './count-badge';

it.each([4, 12, 100])('pins count %i to the same icon corner', count => {
  render(
    <CountBadge count={count}>
      <svg data-testid="cart-icon" />
    </CountBadge>,
  );
  const badge = screen.getByRole('img', { name: String(count) });
  expect(badge.className).toMatch(/\btop-0\b/);
  expect(badge.className).toMatch(/\bright-0\b/);
  expect(badge.textContent).toBe(count > 99 ? '99+' : String(count));
  expect(badge.className).toContain('translate-x-[12px]');
  expect(badge.className).toContain('-translate-y-3/4');
  expect(badge.className).not.toMatch(/-right-1|-top-1|-right-3|-top-3/);
});
