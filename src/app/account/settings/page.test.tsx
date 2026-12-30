import React from 'react';
import { createTranslator } from '@/lib/i18n/dictionary';
import mockEnglish from '../../../../public/locales/en-US/account.json';
import mockChinese from '../../../../public/locales/zh-CN/account.json';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server.node';

const push = jest.fn();
const originalFetch = global.fetch;
const mockFetch = jest.fn();
let mockStatus = 'unauthenticated';
let mockUserId = 'a';
let mockLocale = 'en-US';
const profile = (id: string) => ({ ok: true, json: async () => ({ id, name: id, email: `${id}@example.invalid` }) });

jest.mock('next-auth/react', () => ({
  useSession: () => ({ data: mockStatus === 'authenticated' ? { user: { id: mockUserId } } : null, status: mockStatus, update: jest.fn() }),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

jest.mock('@/hooks/use-i18n', () => ({
  useI18n: () => ({ languages: [{ code: 'en-US', name: 'English' }, { code: 'zh-CN', name: '中文' }] }),
  useStaticTranslations: () => ({
    t: createTranslator(mockLocale === 'en-US' ? mockEnglish : mockChinese),
    locale: mockLocale,
  }),
}));

import AccountSettingsPage from '@/app/account/settings/page';
import { PASSWORD_CHANGE_ENDPOINT } from '@/app/account/settings/constants';

describe('AccountSettingsPage', () => {
  beforeEach(() => {
    push.mockClear();
    mockStatus = 'unauthenticated';
    mockUserId = 'a';
    global.fetch = mockFetch.mockReset();
  });

  afterEach(() => { global.fetch = originalFetch; });

  it('can load, sign in, sign out and sign in again on a single mount', async () => {
    mockStatus = 'loading';
    mockFetch.mockResolvedValue(profile('a'));
    const view = render(<AccountSettingsPage />);
    expect(screen.getByRole('status')).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
    mockStatus = 'authenticated';
    view.rerender(<AccountSettingsPage />);
    expect(await screen.findByDisplayValue('a@example.invalid')).toBeTruthy();
    mockStatus = 'unauthenticated';
    view.rerender(<AccountSettingsPage />);
    expect(push).toHaveBeenCalledWith('/');
    expect(screen.queryByDisplayValue('a@example.invalid')).toBeNull();
    mockStatus = 'authenticated';
    view.rerender(<AccountSettingsPage />);
    expect(await screen.findByDisplayValue('a@example.invalid')).toBeTruthy();
  });

  it.each([['en-US', 'Retry'], ['zh-CN', '重试']])('isolates late results and retries failed profiles in %s', async (locale, retry) => {
    mockLocale = locale;
    mockStatus = 'authenticated';
    let resolveA!: (result: ReturnType<typeof profile>) => void;
    mockFetch.mockReturnValueOnce(new Promise(resolve => { resolveA = resolve; }))
      .mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'unavailable' }) })
      .mockResolvedValueOnce(profile('b'));
    const view = render(<AccountSettingsPage />);
    mockUserId = 'b';
    view.rerender(<AccountSettingsPage />);
    const button = await screen.findByRole('button', { name: retry });
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    expect(await screen.findByDisplayValue('b@example.invalid')).toBeTruthy();
    await act(async () => resolveA(profile('a')));
    expect(screen.queryByDisplayValue('a@example.invalid')).toBeNull();
    expect(screen.getByDisplayValue('b@example.invalid')).toBeTruthy();
    mockUserId = 'c';
    mockFetch.mockResolvedValueOnce(profile('b'));
    view.rerender(<AccountSettingsPage />);
    expect(screen.queryByDisplayValue('b@example.invalid')).toBeNull();
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('does not navigate during server rendering when unauthenticated', () => {
    renderToString(React.createElement(AccountSettingsPage));

    expect(push).not.toHaveBeenCalled();
  });

  it('uses the existing change-password endpoint', () => {
    expect(PASSWORD_CHANGE_ENDPOINT).toBe('/api/user/change-password');
  });
});
