/** @jest-environment node */
import { GET, POST, PUT } from './route';
import prisma from '@/lib/prisma';

jest.mock('@/lib/server/service-copy', () => ({
  serviceLanguages: async () => [],
}));
jest.mock('@/lib/authz', () => ({
  requireAdmin: async () => ({ user: { id: 'admin' } }),
}));
jest.mock('@/lib/server/audit-route', () => ({
  tracked: (handle: unknown) => handle,
}));
jest.mock('@/lib/server/admin-audit', () => ({ audit: jest.fn() }));
jest.mock('@/lib/prisma', () => {
  const serviceRelease = {
    create: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
  };
  return {
    __esModule: true,
    default: {
      serviceRelease,
      $transaction: (run: (db: unknown) => unknown) => run({ serviceRelease }),
    },
  };
});

const key = { locale: 'zh-CN', slug: 'terms' };
const paragraphs = ['服务条款正文'];
const put = (data: object) =>
  PUT(
    new Request('http://localhost/api/admin/service-releases', {
      method: 'PUT',
      body: JSON.stringify({
        ...key,
        revision: 0,
        action: 'save',
        paragraphs,
        ...data,
      }),
    }),
  );

it('only accepts one body per policy and rejects extra registration topics', async () => {
  expect((await put({})).status).toBe(200);
  expect(prisma.serviceRelease.create).toHaveBeenCalledWith({
    data: { scope: 'store', ...key, draft: paragraphs },
  });
  for (const invalid of [[], [' '], ['条款', '隐私']])
    expect((await put({ paragraphs: invalid })).status).toBe(400);
  expect(
    (await put({ slug: 'registration', paragraphs: ['标题', '正文'] })).status,
  ).toBe(400);
  expect(
    (
      await GET(
        new Request(
          'http://localhost/api/admin/service-releases?locale=zh-CN&slug=registration',
        ),
      )
    ).status,
  ).toBe(400);
  expect((await put({ slug: 'returns' })).status).toBe(400);
  expect(prisma.serviceRelease.create).toHaveBeenCalledTimes(1);
});

it('keeps the live policy separate from a pending edit and only approves the saved draft', async () => {
  const row = {
    ...key,
    scope: 'store',
    revision: 3,
    draftFrom: null,
    draftRevision: null,
    approvedFrom: null,
    approvedRevision: null,
    draft: paragraphs,
    approved: ['旧正文'],
    publishedVersion: 1,
    source: 'record',
  };
  jest.mocked(prisma.serviceRelease.findMany).mockResolvedValue([row]);
  jest.mocked(prisma.serviceRelease.findUnique).mockResolvedValue(row);
  const read = await GET(
    new Request(
      'http://localhost/api/admin/service-releases?locale=zh-CN&slug=terms',
    ),
  );
  expect(await read.json()).toMatchObject({
    paragraphs,
    published: row.approved,
  });
  const approve = { action: 'approve', revision: 3, source: 'approval' };
  expect((await put(approve)).status).toBe(400);
  expect((await put({ ...approve, paragraphs: undefined })).status).toBe(200);
  expect(prisma.serviceRelease.update).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        approved: paragraphs,
        publishedVersion: 3,
      }),
    }),
  );
});

it('stores sanitized rich content without scripts, remote resources or download links', async () => {
  const html =
    '<article><h2>T</h2><script>bad()</script><a download href="/file">Read</a><img src="https://external.invalid/tracker"><p onclick="bad()">Text</p></article>';
  expect((await put({ slug: 'privacy', paragraphs: [html] })).status).toBe(200);
  expect(prisma.serviceRelease.create).toHaveBeenCalledWith({
    data: {
      scope: 'store',
      ...key,
      slug: 'privacy',
      draft: ['<article><h2>T</h2>Read<p>Text</p></article>'],
    },
  });
  expect(
    (
      await put({
        paragraphs: ['<article><script>bad()</script></article>'],
      })
    ).status,
  ).toBe(400);
  expect(
    (await put({ slug: 'shipping', paragraphs: ['a'.repeat(5001), 'b', 'c'] }))
      .status,
  ).toBe(400);
});

it('previews safe converted pages without storing a draft or accepting a source file', async () => {
  jest.clearAllMocks();
  const preview = (data: object) =>
    POST(
      new Request('http://localhost/api/admin/service-releases', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    );
  const html =
    '<section><p>正文</p></section><figure><img alt="Page 1" src="data:image/webp;base64,AAAA" /></figure>';
  expect(await (await preview({ html })).json()).toEqual({
    body: '<article>' + html + '</article>',
  });
  expect((await preview({ html, file: 'original' })).status).toBe(400);
  expect(
    (await preview({ html: '<img src="https://invalid.example/test">' }))
      .status,
  ).toBe(400);
  expect(prisma.serviceRelease.create).not.toHaveBeenCalled();
  expect(prisma.serviceRelease.update).not.toHaveBeenCalled();
});
