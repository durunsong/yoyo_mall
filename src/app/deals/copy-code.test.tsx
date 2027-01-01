import { fireEvent, render, screen } from '@testing-library/react';
import { StorefrontContext } from '@/hooks/use-i18n';
import home from '../../../public/locales/en-US/home.json';
import { CopyCode } from './copy-code';

it('only confirms copying the real code after the clipboard succeeds', async () => {
  const writeText = jest
    .fn()
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
  render(
    <StorefrontContext.Provider
      value={{ locale: 'en-US', dictionaries: { home } }}
    >
      <CopyCode code="SALE42" />
    </StorefrontContext.Provider>,
  );
  fireEvent.click(screen.getByRole('button'));
  expect(await screen.findByText('Copy manually')).toBeTruthy();
  fireEvent.click(screen.getByRole('button'));
  expect(await screen.findByText('Copied')).toBeTruthy();
  expect(writeText).toHaveBeenCalledWith('SALE42');
});
