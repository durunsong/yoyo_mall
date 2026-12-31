import { render, screen } from '@testing-library/react';
import { CountBadge } from './count-badge';

it('pins the count to the icon corner so the glyph stays visible', () => {
  render(
    <CountBadge count={12}>
      <svg data-testid="cart-icon" />
    </CountBadge>,
  );
  const badge = screen.getByRole('img', { name: '12' });
  expect(badge.className).toMatch(/\btop-0\b/);
  expect(badge.className).toMatch(/\bright-0\b/);
  expect(badge.className).toMatch(/translate-x-\[calc\(50%\+3px\)\]/);
  expect(badge.className).toMatch(/-translate-y-1\/2/);
  expect(badge.className).not.toMatch(/-right-1|-top-1|-right-3|-top-3/);
});
