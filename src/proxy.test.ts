/** @jest-environment node */
import { NextRequest } from 'next/server';

const mockGetSystemSettings = jest.fn();

jest.mock('@/lib/server/system-settings', () => ({
  getSystemSettings: (...args: unknown[]) => mockGetSystemSettings(...args),
}));

jest.mock('@/lib/server/catalog-path', () => ({
  resolveCatalogPath: jest.fn(),
}));

jest.mock('@/lib/server/admin-audit', () => ({
  currentRole: jest.fn(),
  rejected: jest.fn(),
}));

jest.mock('next-auth/jwt', () => ({
  getToken: jest.fn(),
}));

import { proxy } from './proxy';

describe('proxy locale routing for service pages', () => {
  beforeEach(() => {
    mockGetSystemSettings.mockResolvedValue({
      defaultLanguage: 'zh-CN',
      availableLanguages: ['zh-CN', 'en-US', 'ja-JP'],
    });
  });

  it.each([
    ['/ja-JP/help', 'ja-JP'],
    ['/ja-JP/shipping', 'ja-JP'],
    ['/ja-JP/contact', 'ja-JP'],
    ['/en-US/privacy', 'en-US'],
  ])('forwards x-storefront-home=%s for %s', async (pathname, expected) => {
    const req = new NextRequest(`https://example.com${pathname}`);
    const res = await proxy(req);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-middleware-request-x-storefront-home')).toBe(
      expected,
    );
  });

  it('returns 404 for unpublished locale on service routes', async () => {
    const req = new NextRequest('https://example.com/fr-FR/help');
    const res = await proxy(req);
    expect(res.status).toBe(404);
  });
});
