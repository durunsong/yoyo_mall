/** @jest-environment node */

jest.mock('@/lib/auth', () => ({
  auth: jest.fn(),
}));

jest.mock('@/lib/authz', () => ({
  requireAdmin: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/lib/prisma', () => ({
  prisma: {
    systemSettings: {
      findUnique: jest.fn(),
      upsert: jest.fn().mockResolvedValue({
        id: 'global',
        productDetailConfig: {},
      }),
    },
  },
}));

import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { PUT } from '@/app/api/admin/settings/route';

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
