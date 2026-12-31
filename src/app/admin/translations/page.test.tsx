import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import Translations from './center';
jest.mock('next/navigation', () => ({ useRouter: () => ({}) }));

it('keeps filters while scanning and replaces the results skeleton on error and retry', async () => {
  const original = global.fetch;
  let failed = true;
  global.fetch = jest.fn(async (url: string) => {
    const tasks = url.includes('/tasks');
    return {
      ok: tasks || !failed,
      json: async () =>
        tasks ? { enabled: false, batches: [] } : { rows: [] },
    };
  }) as unknown as typeof fetch;
  try {
    const { container } = render(<Translations languages={[{ code: 'en-US' }]} />);
    const filter = screen.getByRole('searchbox');
    fireEvent.change(filter, { target: { value: 'SKU' } });
    // Task controls and scan results load independently.
    expect(
      screen
        .getAllByRole('status')
        .filter(region => region.querySelector('.skeleton-wave')),
    ).toHaveLength(2);
    await screen.findByRole('alert');
    expect(container.querySelector('.skeleton-wave')).toBeNull();
    failed = false;
    fireEvent.click(screen.getByRole('button', { name: /重新扫描|Rescan/ }));
    expect(container.querySelector('.skeleton-wave')).not.toBeNull();
    await screen.findByText(/筛选结果|Matching fields/);
    expect(screen.getByDisplayValue('SKU')).toBe(filter);
    expect(container.querySelector('.skeleton-wave')).toBeNull();
  } finally {
    global.fetch = original;
  }
});
