/** @jest-environment node */
import { seedSearch } from './storefront-copy';
import type { Prisma } from '@prisma/client';
import { splitStock, demoPlan } from './storefront-demo';

test('splits only sufficient unreserved stock without inflation', () => {
  expect(splitStock(11, 0)).toEqual([6, 5]);
  expect(() => splitStock(1, 0)).toThrow();
  expect(() => splitStock(10, 1)).toThrow();
});

test('only explicitly selected distinct demo families and six to eight deals are eligible', () => {
  const plan = {
    phone: 'phone',
    shoes: 'shoes',
    serum: 'serum',
    care: 'care',
    deals: ['a', 'b', 'c', 'd', 'e', 'f'],
    market: 'US',
  };
  expect(demoPlan.parse(plan)).toEqual(plan);
  expect(demoPlan.safeParse({ ...plan, shoes: 'phone' }).success).toBe(false);
  expect(
    demoPlan.safeParse({ ...plan, deals: ['a', 'b', 'c', 'd', 'e', 'e'] })
      .success,
  ).toBe(false);
});

test('legacy repair retains configured IDs, market restrictions and recommendation targets', async () => {
  const item = {
    id: 'a'.repeat(64),
    kind: 'keyword',
    target: '手机',
    enabled: true,
    recommend: true,
    order: 0,
    zh: '手机',
    en: 'Phones',
    zhAliases: '手机',
    enAliases: 'phone',
    country: 'US',
  };
  const pick = {
    ...item,
    id: 'b'.repeat(64),
    kind: 'product',
    target: 'phone',
    order: 1,
  };
  const config = { zh: '搜索', en: 'Search', items: [item, pick] };
  const upsert = jest.fn();
  const db = {
    searchPromptConfig: { findUnique: async () => ({ config }), upsert },
  } as unknown as Prisma.TransactionClient;
  await seedSearch(db, new Map());
  expect(upsert.mock.calls[0][0].update.config.items).toMatchObject([
    { ...item, recommend: false },
    pick,
  ]);
});
