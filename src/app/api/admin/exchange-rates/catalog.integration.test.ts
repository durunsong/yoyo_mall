/** @jest-environment node */
import { prisma } from '@/lib/prisma';
import { GET, PATCH, PUT } from './route';

jest.mock('server-only', () => ({}), { virtual: true });
jest.mock('@/lib/auth', () => ({
  auth: async () => ({ user: { id: 'operator' } }),
}));
jest.mock('@/lib/authz', () => ({
  requireAdmin: async () => ({ user: { id: 'operator' } }),
}));
const suite = process.env.YOYO_CATALOG_TEST === '1' ? describe : describe.skip;
suite('automatic rate publication on disposable PostgreSQL', () => {
  beforeAll(async () => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_catalog_test')
      throw Error('Test DB only');
    await prisma.user.create({
      data: {
        id: 'operator',
        email: 'operator@example.invalid',
        role: 'ADMIN',
      },
    });
  });
  afterAll(() => prisma.$disconnect());
  const manual = async (revision: number) => {
    const response = await PUT(
      new Request('http://localhost/api/admin/exchange-rates', {
        method: 'PUT',
        body: JSON.stringify({
          base: 'GBP',
          target: 'EUR',
          revision,
          source: 'manual',
          rate: '1.25',
          startsAt: new Date(Date.now() - 60000).toISOString(),
          endsAt: new Date(Date.now() + 3600000).toISOString(),
          adjustment: '0',
          precision: 2,
          rounding: 'HALF_UP',
          reversible: true,
          ending: null,
        }),
      }),
    );
    expect(response.status).toBe(200);
  };
  const enable = (revision: number, policyRevision: number) =>
    PATCH(
      new Request('http://localhost/api/admin/exchange-rates', {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'enable',
          base: 'GBP',
          target: 'EUR',
          revision,
          policyRevision,
          intervalSeconds: 60,
          lifetimeSeconds: 120,
        }),
      }),
    );
  it('rejects enabling the interactive adapter outside the test environment', async () => {
    const flag = process.env.YOYO_CATALOG_TEST;
    try {
      delete process.env.YOYO_CATALOG_TEST;
      expect((await enable(0, 1)).status).toBe(403);
      expect(await (await GET()).json()).toMatchObject({
        refresh: [],
        availableSource: null,
      });
    } finally {
      process.env.YOYO_CATALOG_TEST = flag;
    }
  });
  it('publishes each observation once, checks the manual lock again after I/O and never extends a failed rate', async () => {
    await manual(0);
    expect(await (await GET()).json()).toMatchObject({
      refresh: [],
      availableSource: 'fixture',
    });
    const pair = 'EUR/GBP';
    const { refreshRate, runDueRates } = await import(
      '@/lib/server/rate-refresh'
    );
    const where = { pair };
    const count = () => prisma.rateVersion.count({ where });
    const now = Date.now();
    const sample = (seconds: number) => ({
      base: 'GBP',
      target: 'EUR',
      rate: '1.23456789',
      observedAt: new Date(now - seconds * 1000).toISOString(),
    });
    const read = jest.fn(async () => sample(4));
    const source = { name: 'fixture', read };
    expect(await refreshRate(pair, source)).toBe('DISABLED');
    expect(read).not.toHaveBeenCalled();
    expect((await enable(0, 1)).status).toBe(200);
    await Promise.all([runDueRates(source), runDueRates(source)]);
    expect(await count()).toBe(2);
    const published = await prisma.rateVersion.findFirstOrThrow({
      where,
      orderBy: { revision: 'desc' },
    });
    expect(published.rate.toFixed()).toBe('1.23456789');
    expect(+published.endsAt).toBe(now + 116000);
    read.mockClear();
    await runDueRates(source);
    expect(read).not.toHaveBeenCalled();
    const run = () => refreshRate(pair, source, true);
    expect(await run()).toBe('DUPLICATE');
    read.mockResolvedValueOnce(sample(10));
    expect(await run()).toBe('STALE');
    read.mockResolvedValueOnce({ ...sample(3), rate: '0' });
    expect(await run()).toBe('INVALID');
    read.mockResolvedValueOnce(sample(-600));
    expect(await run()).toBe('INVALID');
    read.mockRejectedValueOnce(new Error('not for display'));
    expect(await run()).toBe('SOURCE_FAILED');
    expect(await count()).toBe(2);
    expect(
      await prisma.rateVersion.findUnique({ where: { id: published.id } }),
    ).toEqual(published);
    read.mockImplementationOnce(async () => {
      await manual(2);
      return sample(2);
    });
    expect(await run()).toBe('CONFLICT');
    expect(await count()).toBe(3);
    const locked = await prisma.rateRefresh.findUniqueOrThrow({ where });
    expect(locked.locked).toBe(true);
    expect((await enable(locked.revision, 3)).status).toBe(200);
    read.mockClear();
    expect(await run()).toBe('LOCKED');
    expect(read).not.toHaveBeenCalled();
    await prisma.rateRefresh.update({
      where,
      data: { locked: false, revision: { increment: 1 } },
    });
    expect(await run()).toBe('DUPLICATE');
    read.mockResolvedValueOnce(sample(1));
    expect(await run()).toBe('PUBLISHED');
    expect(await count()).toBe(4);
    expect(
      (await prisma.rateRefresh.findUniqueOrThrow({ where })).failure,
    ).toBeNull();
    await prisma.rateRefresh.update({ where, data: { enabled: false } });
    read.mockClear();
    expect(await run()).toBe('DISABLED');
    expect(read).not.toHaveBeenCalled();
  });
});
