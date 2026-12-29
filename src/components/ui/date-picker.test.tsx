import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DatePicker } from './date-picker';
import { StorefrontContext } from '@/hooks/use-i18n';
import common from '../../../public/locales/en-US/common.json';

it('navigates leap day by keyboard, cancels without saving and clears a date', async () => {
  const change = jest.fn();
  render(
    <StorefrontContext.Provider
      value={{ locale: 'en-US', dictionaries: { common } }}
    >
      <label htmlFor="dob">Birthday</label>
      <DatePicker id="dob" value="2024-02-28" onChange={change} />
    </StorefrontContext.Provider>,
  );
  const trigger = screen.getByLabelText('Birthday');
  fireEvent.click(trigger);
  fireEvent.keyDown(screen.getByLabelText('2024-02-28'), { key: 'ArrowRight' });
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByLabelText('2024-02-29')),
  );
  fireEvent.click(screen.getByLabelText('2024-02-29'));
  expect(change).toHaveBeenCalledWith('2024-02-29');
  fireEvent.click(trigger);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(change).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByLabelText('Clear date'));
  expect(change).toHaveBeenLastCalledWith('');
});
