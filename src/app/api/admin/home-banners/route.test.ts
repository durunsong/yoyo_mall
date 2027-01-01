/** @jest-environment node */

jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
import { revalidatePath } from 'next/cache';

jest.mock('@/lib/auth', () => ({
  auth: jest.fn().mockResolvedValue({ user: { id: 'admin-1', role: 'ADMIN' } }),
}));

jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  prisma: { adminAudit: { create: jest.fn() } },
  default: {
    $transaction: (fn: (tx: unknown) => unknown) => fn(prisma),
    $queryRaw: async () => [{ role: 'ADMIN' }],
    adminAudit: { create: jest.fn() },
    homeBanner: {
      update: jest.fn().mockResolvedValue({
        id: 'banner-1',
        updatedAt: new Date(),
        imageUrl: '/banner.jpg',
        linkUrl: '/deals',
        altText: 'Updated banner',
      }),
    },
  },
}));

import type { NextRequest } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { PATCH } from '@/app/api/admin/home-banners/route';

describe('PATCH /api/admin/home-banners', () => {
  it('rejects a role without a user id before writing', async () => {
    (auth as jest.Mock).mockResolvedValueOnce({ user: { role: 'ADMIN' } });
    const request = new Request(
      'http://localhost/api/admin/home-banners?id=banner-1',
      {
        method: 'PATCH',
        body: JSON.stringify({ imageUrl: '/banner.jpg' }),
      },
    );

    expect((await PATCH(request as NextRequest)).status).toBe(403);
    expect(prisma.homeBanner.update).not.toHaveBeenCalled();
  });

  it('updates one banner content record', async () => {
    const request = new Request(
      'http://localhost/api/admin/home-banners?id=banner-1',
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          imageUrl: '/banner.jpg',
          linkUrl: '/zh-CN/deals',
          altText: 'Updated banner',
        }),
      },
    );

    const response = await PATCH(request as NextRequest);

    expect(response.status).toBe(200);
    expect(revalidatePath).toHaveBeenCalledWith('/zh-CN');
    expect(revalidatePath).toHaveBeenCalledWith('/en-US');
    expect(revalidatePath).toHaveBeenCalledWith('/ja-JP');
    expect(prisma.homeBanner.update).toHaveBeenCalledWith({
      where: { id: 'banner-1' },
      data: {
        imageUrl: '/banner.jpg',
        linkUrl: '/deals',
        altText: 'Updated banner',
      },
    });
  });
});

it('does not publish a banner with an unsafe target', async () => {
  const request = new Request(
    'http://localhost/api/admin/home-banners?id=banner-1',
    {
      method: 'PATCH',
      body: JSON.stringify({ linkUrl: '//untrusted.invalid' }),
    },
  );
  expect((await PATCH(request as NextRequest)).status).toBe(400);
});

it('does not report a committed banner as failed if path expiry is unavailable', async () => {
  jest.mocked(revalidatePath).mockImplementationOnce(() => {
    throw Error('offline');
  });
  const log = jest.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const request = new Request(
      'http://localhost/api/admin/home-banners?id=banner-1',
      {
        method: 'PATCH',
        body: JSON.stringify({ linkUrl: '/ja-JP/deals' }),
      },
    );
    expect((await PATCH(request as NextRequest)).status).toBe(200);
  } finally {
    log.mockRestore();
  }
});
