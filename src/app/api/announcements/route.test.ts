/** @jest-environment node */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    announcement: {
      findMany: jest.fn(),
      create: jest.fn(),
    },
    announcementConfig: {
      upsert: jest.fn(),
    },
  },
}));

import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { GET } from '@/app/api/announcements/route';

describe('GET /api/announcements', () => {
  it('returns an empty public feed when announcement storage is unavailable', async () => {
    jest.mocked(prisma.announcement.findMany).mockRejectedValueOnce(
      new Error('DATABASE_URL is missing'),
    );

    const response = await GET({
      url: 'http://localhost/api/announcements?active=true&includeConfig=true',
    } as NextRequest);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      data: [],
      config: null,
      meta: { total: 0 },
    });
  });

  it.each(['list', 'config'])('reports %s failures to the admin editor', async source => {
    if (source === 'list') {
      jest.mocked(prisma.announcement.findMany).mockRejectedValueOnce(Error());
    } else {
      jest.mocked(prisma.announcement.findMany).mockResolvedValueOnce([]);
      jest.mocked(prisma.announcementConfig.upsert).mockRejectedValueOnce(Error());
    }
    const response = await GET({
      url: 'http://localhost/api/announcements?manage=1&includeConfig=true',
    } as NextRequest);
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ success: false });
  });
});
