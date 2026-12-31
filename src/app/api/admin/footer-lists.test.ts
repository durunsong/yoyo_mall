/** @jest-environment node */
import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma';
import { GET as sections } from './footer-sections/route';
import { GET as socials } from './footer-socials/route';

jest.mock('@/lib/auth', () => ({
  auth: async () => ({ user: { role: 'ADMIN' } }),
}));
jest.mock('@/lib/prisma', () => ({
  footerSection: { findMany: jest.fn() },
  footerSocial: { findMany: jest.fn() },
}));

it.each([
  ['sections', sections, prisma.footerSection.findMany],
  ['socials', socials, prisma.footerSocial.findMany],
] as const)(
  'distinguishes failed and empty footer %s reads',
  async (key, get, query) => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const request = new NextRequest(
        'http://localhost/api/admin/footer-' + key,
      );
      (query as jest.Mock)
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce([]);
      const failed = await get(request);
      expect(failed.status).toBe(503);
      expect(await failed.json()).not.toHaveProperty(key);
      const empty = await get(request);
      expect(empty.status).toBe(200);
      expect(await empty.json()).toHaveProperty(key, []);
    } finally {
      log.mockRestore();
    }
  },
);
