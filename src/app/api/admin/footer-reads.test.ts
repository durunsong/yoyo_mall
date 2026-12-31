/** @jest-environment node */
import { NextRequest } from 'next/server';
import { GET as sections } from './footer-sections/route';
import { GET as socials } from './footer-socials/route';
import prisma from '@/lib/prisma';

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
  'does not turn failed %s reads into empty results',
  async (key, read, find) => {
    const request = new NextRequest('http://localhost/api/admin/footer-' + key);
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      (find as jest.Mock)
        .mockRejectedValueOnce(new Error('private'))
        .mockResolvedValueOnce([]);
      const failed = await read(request);
      expect(failed.status).toBe(503);
      expect(await failed.text()).not.toContain('private');
      const empty = await read(request);
      expect(empty.status).toBe(200);
      expect(await empty.json()).toMatchObject({ [key]: [] });
    } finally {
      log.mockRestore();
    }
  },
);
