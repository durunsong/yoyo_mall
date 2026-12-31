import { claim } from './translation-jobs';
import { prisma } from '@/lib/prisma';
jest.mock('./translation-drafts', () => ({ canReuse: async () => false }));
jest.mock('@/lib/prisma', () => ({ prisma: { $transaction: jest.fn() } }));
jest.mock('./admin-audit', () => ({ audit: jest.fn() }));

test('paid work cannot be claimed when the hard limit is unknown', async () => {
  const task = {
    batch: 'a',
    key: 'b',
    operator: 'manager',
    lane: 'fast',
    attempts: 0,
    locale: 'en-US',
    resource: 'product:1',
  };
  const update = jest.fn().mockResolvedValue({ ...task, state: 'running' });
  const db = {
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn().mockResolvedValue([task]),
    translationTask: { updateMany: jest.fn(), update },
    translationBudget: { findUnique: jest.fn().mockResolvedValue(null) },
  };
  (prisma.$transaction as jest.Mock).mockImplementation(fn => fn(db));
  expect(await claim()).toBeNull();
  expect(update).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ paused: true, error: 'BUDGET' }),
    }),
  );
});
import { periods, settle, settlement } from './translation-budget';
test('UTC boundaries, unknown receipts and replay preserve the original reservation period', async () => {
  const before = new Date('2026-12-31T23:59:59.999Z'),
    after = new Date(+before + 1);
  expect(periods(before).month.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  expect(periods(after)).toEqual({ month: after, day: after });
  expect(settlement('accepted')).toEqual({ state: 'unknown', actual: null });
  expect(settlement('rejected')).toEqual({ state: 'released', actual: 0 });
  const entry = { period: before, state: 'sent', actual: null };
  const db = {
    translationUsage: {
      updateMany: jest.fn(({ where, data }) => {
        if (
          where.id === 'call' &&
          !where.reserved &&
          where.state.in.includes(entry.state)
        )
          Object.assign(entry, data);
      }),
    },
  } as unknown as Parameters<typeof settle>[0];
  await settle(db, 'call', 'unknown');
  expect(entry.actual).toBeNull();
  await settle(db, 'call', 'accepted', 6);
  await settle(db, 'call', 'accepted', 12);
  expect(entry).toEqual({ period: before, state: 'settled', actual: 6 });
});
