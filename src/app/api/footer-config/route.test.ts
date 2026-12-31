/** @jest-environment node */

jest.mock('@/lib/server/storefront-locale', () => ({ storefrontLocale: async()=> 'en-US', storefrontSettings: async()=>({}) }));
jest.mock('@/lib/server/store-pages', () => ({ publicPages: jest.fn().mockResolvedValue({ links:[] }) }));
jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  default: {
    serviceRelease: { findMany: jest.fn().mockResolvedValue([]) },
    footerSection: { findMany: jest.fn() },
    footerContact: { findMany: jest.fn() },
    footerSocial: { findMany: jest.fn() },
  },
}));

import type { NextRequest } from 'next/server';
import prisma from '@/lib/prisma';
import { GET } from '@/app/api/footer-config/route';

describe('GET /api/footer-config', () => {
  it('returns a retryable error when storage is unavailable', async () => {
    jest
      .mocked(prisma.footerSection.findMany)
      .mockRejectedValueOnce(new Error('DATABASE_URL is missing'));

    const response = await GET({
      url: 'http://localhost/api/footer-config',
    } as NextRequest);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.not.toHaveProperty('contacts');
  });
  it('does not publish unverified contacts or empty sections', async () => {
    jest
      .mocked(prisma.footerSection.findMany)
      .mockResolvedValueOnce([{ links: [] }] as never);
    jest.mocked(prisma.footerSocial.findMany).mockResolvedValueOnce([]);
    jest
      .mocked(prisma.footerContact.findMany)
      .mockResolvedValueOnce([
        {
          id: 'seed',
          value: 'support@yoyomall.com',
          type: 'email',
          isActive: true,
        },
      ] as never);
    const response = await GET({} as NextRequest);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      contacts: [],
      sections: [],
    });
  });
  it('loads header pages in the locale requested by the storefront', async () => {
    const { publicPages } = jest.requireMock('@/lib/server/store-pages') as {
      publicPages: jest.Mock;
    };
    jest.mocked(prisma.footerSection.findMany).mockResolvedValueOnce([] as never);
    jest.mocked(prisma.footerSocial.findMany).mockResolvedValueOnce([]);
    jest.mocked(prisma.footerContact.findMany).mockResolvedValueOnce([] as never);
    const response = await GET({
      url: 'http://localhost/api/footer-config?locale=en-US',
      nextUrl: new URL('http://localhost/api/footer-config?locale=en-US'),
    } as NextRequest);
    expect(response.status).toBe(200);
    expect(publicPages).toHaveBeenCalledWith(undefined, 'en-US');
  });
});
