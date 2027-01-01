/** @jest-environment node */
import { GET } from './route';
import prisma from '@/lib/prisma';

jest.mock('@/lib/server/storefront-locale', () => ({
  storefrontSettings: async () => ({
    availableLanguages: ['zh-CN', 'en-US', 'ja-JP'],
    languageFallbacks: { 'ja-JP': 'en-US' },
  }),
}));
jest.mock('@/lib/server/service-copy', () => ({
  serviceLanguages: async () => [
    { code: 'ja-JP', source: 'en-US', state: 'published' },
  ],
}));
jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  default: { serviceRelease: { findMany: jest.fn() } },
}));
const read = (lang = 'zh-CN') =>
  GET(
    new Request('http://localhost/api/registration-agreements?locale=' + lang),
  );
const find = jest.mocked(prisma.serviceRelease.findMany);
const row = {
  scope: 'store',
  locale: 'zh-CN',
  slug: 'registration',
  revision: 3,
  publishedVersion: 2,
  source: 'internal',
  draftFrom: null,
  draftRevision: null,
  approvedFrom: null,
  approvedRevision: null,
  draft: ['draft', 'draft'],
  approved: ['会员协议', '会员正文', '积分规则', '积分正文'],
};
it('exposes only approved terms and privacy in this language, ignoring legacy supplements', async () => {
  find.mockResolvedValue([
    row,
    { ...row, slug: 'terms', approved: ['本地条款'] },
    { ...row, slug: 'privacy', approved: ['本地隐私'] },
    { ...row, scope: 'other', slug: 'terms', approved: ['other'] },
  ]);
  const response = await read();
  expect(response.headers.get('Cache-Control')).toContain('no-store');
  expect(await response.json()).toEqual([
    { title: '服务条款', body: '本地条款' },
    { title: '隐私政策', body: '本地隐私' },
  ]);
  expect(await (await read('en-US')).json()).toEqual([
    { title: 'Terms of service', body: expect.any(String) },
    { title: 'Privacy policy', body: expect.any(String) },
  ]);
});
it('never asks for consent to a missing required policy or unapproved version', async () => {
  find.mockResolvedValue([{ ...row, slug: 'privacy', publishedVersion: 0 }]);
  expect((await read()).status).toBe(503);
  expect((await read('bad')).status).toBe(400);
});

it('uses the published storefront fallback for an extended language', async () => {
  find.mockResolvedValue([
    { ...row, locale: 'en-US', slug: 'terms', approved: ['English terms'] },
  ]);
  const response = await read('ja-JP');
  expect(await response.json()).toEqual([
    { title: '利用規約', body: 'English terms' },
    { title: 'プライバシーポリシー', body: expect.any(String) },
  ]);
});
