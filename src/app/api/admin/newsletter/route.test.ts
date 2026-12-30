/** @jest-environment node */

jest.mock('@/lib/server/admin-audit', () => ({ audit: jest.fn() }));
jest.mock('@/lib/auth', () => ({
  auth: jest.fn(),
}));

jest.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: (run: (db: unknown) => unknown) => run(prisma),
    newsletterSubscriber: {
      findMany: jest.fn(),
    },
  },
}));

import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { GET as getSubscribers } from '@/app/api/admin/newsletter/subscribers/route';
import { GET as exportSubscribers } from '@/app/api/admin/newsletter/export/route';

describe('admin newsletter authorization', () => {
  beforeEach(() => {
    jest.mocked(auth).mockResolvedValue({
      user: { id: 'operator', role: 'SUPER_ADMIN' },
    } as never);
    jest.mocked(prisma.newsletterSubscriber.findMany).mockResolvedValue([]);
  });

  it('allows SUPER_ADMIN to view subscribers', async () => {
    const response = await getSubscribers();

    expect(response.status).toBe(200);
  });

  it('allows SUPER_ADMIN to export subscribers', async () => {
    const response = await exportSubscribers();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/csv');
  });
});

it('excludes unverified, bounced and withdrawn duplicates and exports a confirmed address only once', async () => {
  jest
    .mocked(auth)
    .mockResolvedValue({ user: { id: 'operator', role: 'ADMIN' } } as never);
  const valid = {
    status: 'ACTIVE',
    confirmedAt: new Date(),
    subscribedAt: new Date(),
    unsubscribedAt: null,
    email: 'buyer@example.invalid',
    source: 'footer',
  };
  jest
    .mocked(prisma.newsletterSubscriber.findMany)
    .mockResolvedValue([
      valid,
      { ...valid, email: 'BUYER@example.invalid' },
      { ...valid, email: 'member@example.invalid', confirmedAt: null },
      { ...valid, email: 'hidden@example.invalid' },
      { ...valid, email: 'HIDDEN@example.invalid', status: 'UNSUBSCRIBED' },
      { ...valid, email: 'bounced@example.invalid', status: 'BOUNCED' },
    ] as never);
  const csv = await (await exportSubscribers()).text();
  expect(csv.match(/buyer@example.invalid/gi)).toHaveLength(1);
  expect(csv).not.toMatch(/member|hidden|bounced/i);
});
