/** @jest-environment node */
const mockChoice = jest.fn();
jest.mock('next/headers', () => ({
  cookies: async () => ({ get: mockChoice }),
  headers: async () => new Headers(),
}));
jest.mock('next/navigation', () => ({
  redirect: jest.fn(),
}));

jest.mock('@/lib/server/system-settings', () => ({
  getSystemSettings: jest.fn(),
}));
jest.mock('@/lib/auth', () => ({ auth: async () => null }));

import { redirect } from 'next/navigation';
import { getSystemSettings } from '@/lib/server/system-settings';
import RootPage from '@/app/page';

describe('RootPage', () => {
  it('uses the configured default language before redirecting', async () => {
    jest.mocked(getSystemSettings).mockResolvedValue({
      defaultLanguage: 'zh-CN',
    } as Awaited<ReturnType<typeof getSystemSettings>>);

    await RootPage();

    expect(getSystemSettings).toHaveBeenCalledTimes(1);
    expect(redirect).toHaveBeenCalledWith('/zh-CN');
  });
  it('honors an explicit user choice on unprefixed routes', async () => {
    mockChoice.mockReturnValue({ value: 'en-US' });
    jest
      .mocked(getSystemSettings)
      .mockResolvedValue({ defaultLanguage: 'zh-CN' } as Awaited<
        ReturnType<typeof getSystemSettings>
      >);
    await RootPage();
    expect(redirect).toHaveBeenLastCalledWith('/en-US');
  });
});

it('retains repeated search terms and page in the root redirect', async () => {
  mockChoice.mockReturnValue({ value: 'zh-CN' });
  await RootPage({
    searchParams: Promise.resolve({ search: ['a b', 'c'], page: '2' }),
  });
  expect(redirect).toHaveBeenLastCalledWith(
    '/zh-CN?search=a+b&search=c&page=2',
  );
});

it('ignores a cookie when the administrator withdraws that language', async () => {
  mockChoice.mockReturnValue({ value: 'zh-CN' });
  jest.mocked(getSystemSettings).mockResolvedValue({
    defaultLanguage: 'en-US',
    availableLanguages: ['en-US'],
  } as Awaited<ReturnType<typeof getSystemSettings>>);
  await RootPage();
  expect(redirect).toHaveBeenLastCalledWith('/en-US');
});
