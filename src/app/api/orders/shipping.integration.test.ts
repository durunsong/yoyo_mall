/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { GET as exportList } from '../admin/orders/route';
import { POST } from './route';
import { GET as detail } from './[id]/route';
import { GET as picking } from '../admin/orders/[id]/route';

jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
const integration =
  process.env.YOYO_ADDRESS_TEST === '1' ? describe : describe.skip;
integration('shipping confirmation on disposable PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL!);
    if (url.hostname !== '127.0.0.1' || url.pathname !== '/yoyo_address_test')
      throw Error('Test DB only');
  });
  afterAll(() => prisma.$disconnect());
  async function fixture() {
    const key = randomUUID();
    const user = await prisma.user.create({
      data: { email: `${key}@example.invalid` },
    });
    const address = {
      firstName: 'Test',
      lastName: 'Buyer',
      country: key.toUpperCase(),
      city: 'Test',
      state: 'CA',
      addressLine1: 'Test Street',
      addressLine2: '2',
      postalCode: '90000',
      phone: '2025550100',
    };
    const first = await prisma.address.create({
      data: { ...address, addressLine2: '1', userId: user.id, isDefault: true },
    });
    const second = await prisma.address.create({
      data: { ...address, userId: user.id },
    });
    const market = await prisma.marketConfig.create({
      data: {
        countryCode: address.country,
        countryName: 'Test',
        dutyRate: 0, taxRate: 0, insuranceRate: 0, quoteTtlSeconds: 300,
        shippingZones: { create: { code: key, name: 'Test', baseFee: 0 } },
      },
    });
    const product = await prisma.product.create({
      data: {
        name: 'Test',
        price: 10, weight: 0.5,
        sku: key,
        slug: key,
        currency: 'USD',
        status: 'PUBLISHED',
        category: { create: { name: key, slug: key } },
        inventory: { create: { quantity: 10 } },
      },
    });
    const shippingAddress = { ...address, email: 'notify@example.invalid' };
    await prisma.cartItem.create({ data: { userId: user.id, productId: product.id, quantity: 1 } });
    const request = (values: object) => {
      (auth as jest.Mock).mockResolvedValueOnce({ user });
      return POST(
        new NextRequest('http://localhost/api/orders', {
          method: 'POST',
          body: JSON.stringify({
            items: [{ productId: product.id, quantity: 1, unitPrice: 10 }],
            paymentMethod: 'CREDIT_CARD',
            ...values,
          }),
        }),
      );
    };
    const submit = async (values: object) => {
      const first = await request(values);
      if (first.status !== 409) return first;
      const { quote } = await first.clone().json();
      return quote ? request({ ...values, quoteId: quote.id }) : first;
    };
    const read = async (id: string, admin = false, viewer = user) => {
      (auth as jest.Mock).mockResolvedValueOnce({
        user: { ...viewer, role: admin ? 'ADMIN' : 'CUSTOMER' },
      });
      const response = await (admin ? picking : detail)(
        new NextRequest('http://localhost/api/orders/' + id),
        { params: Promise.resolve({ id }) },
      );
      return response.json();
    };
    return { user, market, first, second, submit, read, shippingAddress };
  }
  it('uses the edited confirmation without overwriting A or B; only explicit intent changes default', async () => {
    const { first, second, user, submit, read, shippingAddress } =
      await fixture();
    const edited = {
      ...shippingAddress,
      addressLine2: '3',
      phone: '+1 202 555 0101',
    };
    const response = await submit({ shippingAddress: edited });
    expect(response.status).toBe(201);
    const { data } = await response.json();
    expect((await read(data.id)).data).toMatchObject({
      shippingAddress: edited,
      shippingAddressSource: 'snapshot',
    });
    expect(await prisma.address.count({ where: { userId: user.id } })).toBe(2);
    expect(
      (await prisma.address.findUniqueOrThrow({ where: { id: first.id } }))
        .isDefault,
    ).toBe(true);
    expect(
      (
        await submit({
          shippingAddress,
          shippingAddressId: second.id,
          setDefault: true,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await prisma.address.findMany({
          where: { userId: user.id, isDefault: true },
        })
      ).map(a => a.id),
    ).toEqual([second.id]);
  });
  it('keeps both details fixed after edits and deletion; distinguishes fallback from missing and denies another buyer', async () => {
    const { second, submit, read, shippingAddress } = await fixture();
    const response = await submit({
      shippingAddressId: second.id,
      shippingAddress,
    });
    expect(response.status).toBe(201);
    const {
      data: { id },
    } = await response.json();
    const other = await fixture();
    expect((await read(id, false, other.user)).error).toBe('ORDER_NOT_FOUND');
    await prisma.address.update({
      where: { id: second.id },
      data: { addressLine2: 'Changed' },
    });
    for (const admin of [false, true])
      expect((await read(id, admin)).data.shippingAddress).toEqual(
        shippingAddress,
      );
    const legacy = await submit({
      shippingAddressId: second.id,
      shippingAddress: { ...shippingAddress, addressLine2: 'Changed' },
    });
    const legacyId = (await legacy.json()).data.id;
    await prisma.order.update({
      where: { id: legacyId },
      data: { shippingAddressSnapshot: Prisma.DbNull },
    });
    expect((await read(legacyId)).data.shippingAddressSource).toBe(
      'addressBook',
    );
    await prisma.address.delete({ where: { id: second.id } });
    for (const admin of [false, true]) {
      expect((await read(id, admin)).data.shippingAddress).toEqual(
        shippingAddress,
      );
      expect((await read(legacyId, admin)).data).toMatchObject({
        shippingAddress: null,
        shippingAddressSource: 'missing',
      });
    }
  });
  it('rejects invalid, stale, unowned, deleted and disabled destinations before writing', async () => {
    const { second, user, market, submit, shippingAddress } = await fixture();
    const other = await fixture();
    for (const bad of [
      { phone: 'not a number' },
      { email: 'oops' },
      { postalCode: ' ' },
      { country: 'ZZ' },
      { addressLine2: 'x'.repeat(501) },
    ]) {
      expect(
        (await submit({ shippingAddress: { ...shippingAddress, ...bad } }))
          .status,
      ).toBe(400);
    }
    for (const id of [second.id, other.second.id]) {
      expect(
        (
          await submit({
            shippingAddressId: id,
            shippingAddress: { ...shippingAddress, addressLine2: 'stale' },
          })
        ).ok,
      ).toBe(false);
    }
    await prisma.address.delete({ where: { id: second.id } });
    expect(
      (await submit({ shippingAddressId: second.id, shippingAddress })).ok,
    ).toBe(false);
    await prisma.shippingZone.updateMany({
      where: { marketId: market.id },
      data: { enabled: false },
    });
    expect((await submit({ shippingAddress })).ok).toBe(false);
    expect(await prisma.order.count({ where: { userId: user.id } })).toBe(0);
  });
  it('does not accept an ID in place of an explicit confirmation', async () => {
    const { second, submit } = await fixture();
    expect((await submit({ shippingAddressId: second.id })).status).toBe(400);
  });
  it('excludes shipping PII from the admin export list', async () => {
    const { user, submit, shippingAddress } = await fixture();
    const { data } = await (await submit({ shippingAddress })).json();
    (auth as jest.Mock).mockResolvedValueOnce({
      user: { ...user, role: 'ADMIN' },
    });
    const result = await exportList(
      new NextRequest(
        'http://localhost/api/admin/orders?search=' + data.orderNumber,
      ),
    );
    const rows = (await result.json()).data;
    expect(rows).toHaveLength(1);
    expect(rows[0]).not.toHaveProperty('shippingAddress');
    expect(rows[0]).not.toHaveProperty('shippingAddressSnapshot');
  });
  it('blocks shipments exceeding the configured zone weight', async () => {
    const { market, submit, shippingAddress } = await fixture();
    await prisma.shippingZone.updateMany({
      where: { marketId: market.id },
      data: { maxWeight: 0.1 },
    });
    expect((await submit({ shippingAddress })).status).toBe(400);
  });
  it('accepts an empty postal code only where configured', async () => {
    const { market, submit, shippingAddress } = await fixture();
    await prisma.marketConfig.update({
      where: { id: market.id },
      data: { requiresPostalCode: false },
    });
    expect(
      (
        await submit({
          shippingAddress: { ...shippingAddress, postalCode: '' },
        })
      ).status,
    ).toBe(201);
  });
});
