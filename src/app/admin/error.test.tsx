import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import AdminError from './error';

it('offers a fresh segment read and an exit without exposing exception details', () => {
  const retry = jest.fn();
  render(<AdminError error={new Error('internal detail')} retry={retry} />);
  const alert = screen.getByRole('alert');
  expect(alert.textContent).not.toContain('internal detail');
  expect(screen.getByRole('link').getAttribute('href')).toBe(
    '/admin/dashboard',
  );
  fireEvent.click(screen.getByRole('button'));
  expect(retry).toHaveBeenCalledTimes(1);
});
