import { render, screen } from '@testing-library/react';
import { StorefrontContext } from '@/hooks/use-i18n';
import LanguageSwitcher from './language-switcher';

jest.mock('next/navigation', () => ({ useRouter: () => ({}) }));

test.each(['select', 'button'] as const)(
  '%s reads the accessible name from the active pack',
  mode => {
    render(
      <StorefrontContext.Provider
        value={{
          locale: 'fr-FR',
          available: ['fr-FR', 'ja-JP'],
          dictionaries: { navigation: { changeLanguage: 'Changer de langue' } },
        }}
      >
        <LanguageSwitcher mode={mode} />
      </StorefrontContext.Provider>,
    );
    expect(
      screen.getByRole('button', { name: 'Changer de langue' }),
    ).toBeTruthy();
  },
);
