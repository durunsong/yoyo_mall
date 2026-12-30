import { fireEvent, render, screen } from '@testing-library/react';
import { Input } from './input';

it('keeps zero visible and respects read-only controls', () => {
  render(<Input clearable value={0} readOnly />);
  expect(screen.getByDisplayValue('0')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});

it('clears default text with a real change event and restores focus', () => {
  const changed = jest.fn();
  render(
    <Input
      name="q"
      clearable
      defaultValue="shoes"
      onChange={e => changed(e.currentTarget.name, e.currentTarget.value)}
    />,
  );
  const field = screen.getByDisplayValue('shoes');
  fireEvent.click(screen.getByRole('button'));
  expect(changed).toHaveBeenCalledWith('q', '');
  expect(document.activeElement).toBe(field);
  expect(screen.queryByRole('button')).toBeNull();
});
