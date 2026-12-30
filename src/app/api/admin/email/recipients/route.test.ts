/** @jest-environment node */
import { NextRequest } from 'next/server';
import { GET } from './route';
const mockPeople = [
  'unsubscribed',
  'member',
  'pending',
  'buyer',
  'BUYER',
  'old',
].map(id => ({
  id,
  email: id + '@example.invalid',
  role: 'CUSTOMER',
  addresses: [],
  _count: { orders: 0 },
  marketing: {
    country: id === 'old' ? 'CA' : 'US',
    tags: ['VIP'],
    locale: 'en-US',
  },
}));
jest.mock('@/lib/auth', () => ({
  auth: async () => ({
    user: { id: 'operator', email: 'admin@example.invalid', role: 'ADMIN' },
  }),
}));
jest.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: async () => ({ id: 'operator', role: 'ADMIN' }),
      findMany: async () => mockPeople,
      count: async () => mockPeople.length,
    },
    newsletterSubscriber: {
      findMany: async () =>
        mockPeople
          .filter(p => p.id !== 'member')
          .map(p => ({
            id: p.id,
            email: p.email,
            status: p.id === 'unsubscribed' ? 'UNSUBSCRIBED' : 'ACTIVE',
            confirmedAt: p.id === 'pending' ? null : new Date(),
            unsubscribedAt: null,
          })),
    },
    marketConfig: {
      findMany: async () => [{ countryCode: 'US' }, { countryCode: 'CA' }],
    },
  },
}));
test('filters explicit tags and market before pagination; membership is not consent', async () => {
  const read = async () =>
    (
      await GET(
        new NextRequest(
          'http://localhost/api/admin/email/recipients?tag=VIP&country=US',
        ),
      )
    ).json();
  const result = await read();
  expect(result.data.pagination.total).toBe(1);
  expect(result.data.recipients[0].email.toLowerCase()).toBe(
    'buyer@example.invalid',
  );
  mockPeople[3].id = 'unsubscribed';
  expect((await read()).data.pagination.total).toBe(0);
});
