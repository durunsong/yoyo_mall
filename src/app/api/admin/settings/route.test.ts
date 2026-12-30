/** @jest-environment node */

jest.mock('@/lib/auth', () => ({
  auth: jest.fn(),
}));

jest.mock('@/lib/authz', () => ({
  requireAdmin: jest.fn().mockResolvedValue({ user: { id: 'staff' } }),
}));

jest.mock('@/lib/server/storefront-fields', () => ({
  storefrontFields: jest
    .fn()
    .mockResolvedValue({ settings: { languageDirectory: true } }),
}));

jest.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: (fn: (tx: unknown) => unknown) => fn(prisma),
    $queryRaw: async () => [{ role: 'ADMIN' }],
    adminAudit: { create: jest.fn() },
    systemSettings: {
      findUnique: jest.fn(),
      upsert: jest.fn().mockResolvedValue({
        id: 'global',
        updatedAt: new Date(),
        productDetailConfig: {},
      }),
    },
  },
}));

import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { storefrontFields } from '@/lib/server/storefront-fields';
import { GET, PUT } from '@/app/api/admin/settings/route';

describe('PUT /api/admin/settings', () => {
  it('does not persist unsupported payment providers as enabled', async () => {
    const request = new Request('http://localhost/api/admin/settings', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        alipayEnabled: true,
        alipayAppId: 'unexpected-app-id',
        wechatPayEnabled: true,
        wechatPayMchId: 'unexpected-mch-id',
      }),
    });

    const response = await PUT(request as NextRequest);

    expect(response.status).toBe(200);
    expect(prisma.systemSettings.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          alipayEnabled: false,
          wechatPayEnabled: false,
        }),
      }),
    );
  });
});

test.each([
  { defaultLanguage: 'fr-FR' },
  {
    defaultLanguage: 'en-US',
    languageDirectory: [{ code: 'en-US', state: 'disabled' }],
  },
  {
    defaultLanguage: 'en-US',
    languageDirectory: [
      { code: 'en-US', state: 'published' },
      { code: 'en-US', state: 'draft' },
    ],
  },
  {
    defaultLanguage: 'en-US',
    languageDirectory: [
      { code: 'en-US', state: 'published' },
      { code: 'fr-FR', state: 'published' },
    ],
  },
])(
  'rejects invalid language mutations before writing settings: %j',
  async body => {
    jest.clearAllMocks();
    const response = await PUT(
      new Request('http://localhost/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(body),
      }) as NextRequest,
    );
    expect(response.status).toBe(400);
    expect(prisma.systemSettings.upsert).not.toHaveBeenCalled();
  },
);

test('a legacy default-only edit keeps the saved directory and guards against concurrent withdrawal', async () => {
  const snapshot = { languageDirectory: null, updatedAt: new Date() };
  jest
    .mocked(prisma.systemSettings.findUnique)
    .mockResolvedValueOnce(snapshot as never);
  const response = await PUT(
    new Request('http://localhost/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ defaultLanguage: 'zh-CN' }),
    }) as NextRequest,
  );
  expect(response.status).toBe(200);
  expect(prisma.systemSettings.upsert).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: { id: 'global', updatedAt: snapshot.updatedAt },
      update: { defaultLanguage: 'zh-CN' },
    }),
  );
});

const edit = (data: object) =>
  PUT(
    new Request('http://localhost/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    }) as NextRequest,
  );
const published = {
  defaultLanguage: 'zh-CN',
  languageDirectory: [{ code: 'zh-CN', state: 'published' }],
};

test('directory writes require a client version and guard the entire edit', async () => {
  jest.clearAllMocks();
  expect((await edit(published)).status).toBe(409);
  expect(prisma.systemSettings.upsert).not.toHaveBeenCalled();
  const updatedAt = new Date();
  expect((await edit({ ...published, updatedAt })).status).toBe(200);
  expect(prisma.systemSettings.upsert).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: 'global', updatedAt },
    }),
  );
});

test('legacy admin settings are readable but not writable until migration', async () => {
  const fields = {
    settings: { languageDirectory: false, defaultLanguage: true },
  } as never;
  jest
    .mocked(storefrontFields)
    .mockResolvedValueOnce(fields)
    .mockResolvedValueOnce(fields);
  jest
    .mocked(prisma.systemSettings.findUnique)
    .mockResolvedValueOnce({ defaultLanguage: 'zh' } as never);
  const result = await GET(
    new Request('http://localhost/api/admin/settings') as NextRequest,
  );
  expect(await result.json()).toMatchObject({
    readOnly: true,
    data: { defaultLanguage: 'zh' },
  });
  expect((await edit(published)).status).toBe(503);
});

test('invalid required site name is rejected instead of writing or crashing', async () => {
  expect((await edit({ ...published, siteName: null })).status).toBe(400);
});

test('rejects an unsupported base currency before writing settings', async () => {
  jest.clearAllMocks();
  const response = await PUT(
    new Request('http://localhost/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ defaultCurrency: 'XYZ' }),
    }) as NextRequest,
  );
  expect(response.status).toBe(400);
  expect(prisma.systemSettings.upsert).not.toHaveBeenCalled();
});
