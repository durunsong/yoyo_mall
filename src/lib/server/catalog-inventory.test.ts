import { catalogPage, describeFields } from './catalog-inventory';
import { coverage } from '../i18n/coverage';

test('a declared sample gets coverage, a stable editor and source-sensitive versions', () => {
  const sample = {
    resource: 'guide:a',
    field: 'title',
    original: '使用指南',
    context: 'checkout',
    label: '标题',
  };
  const adapter = { editor: '/admin/guides', kind: 'guide', id: 'a' };
  const [first] = describeFields(adapter, [sample], 'en-US', 'zh-CN');
  expect(coverage([first])).toMatchObject({ complete: 0, total: 1 });
  const [other] = describeFields(adapter, [sample], 'en-US', 'ja-JP');
  expect(other.sourceVersion).not.toEqual(first.sourceVersion);
  expect(
    coverage([
      {
        ...other,
        text: 'Guide',
        published: true,
        translatedFrom: first.sourceVersion,
      },
    ]).rows[0],
  ).toMatchObject({
    status: 'stale',
    editor: adapter.editor,
    owner: 'guide:a',
  });
});

test('single-resource scan reads just that product and its own translation keys', async () => {
  const product = jest.fn().mockResolvedValue([
    {
      id: 'p',
      name: '标题',
      price: 100,
      variants: [{ id: 'v', name: '小号', sku: 'PRIVATE' }],
    },
  ]);
  const translations = jest.fn().mockResolvedValue([]);
  const db = {
    product: { findMany: product },
    productCopyDraft: { findMany: jest.fn().mockResolvedValue([]) },
    catalogTranslation: { findMany: translations },
  };
  const page = await catalogPage(db as never, 'en-US', 'zh-CN', {
    kind: 'product',
    scope: 'preparation',
    id: 'p',
    limit: 20,
  });
  expect(product).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ id: 'p' }),
      take: 1,
    }),
  );
  expect(translations.mock.calls[0][0].where.resource.in).toEqual([
    'product:p',
    'variant:v',
  ]);
  expect(page.entries.map(row => row.original)).toEqual(['标题', '小号']);
  expect(JSON.stringify(page)).not.toMatch(/PRIVATE|price/);
});

test('global and single-owner scans agree on explicit language and unknown legacy provenance', async () => {
  const { inventory } = await import('./translation-inventory');
  const db = {
    systemSettings: {
      findUnique: async () => ({
        languageDirectory: [{ code: 'ja-JP', source: 'zh-CN', state: 'draft' }],
      }),
    },
    coupon: { findMany: async () => [] },
    footerSection: { findMany: async () => [] },
    serviceRelease: { findMany: async () => [] },
    storePage: { findMany: async () => [] },
    homeConfig: { findFirst: async () => null },
    homeRelease: { findMany: async () => [] },
    homeBanner: { findMany: async () => [] },
    campaignCopy: { findMany: async () => [] },
    announcement: { findMany: async () => [] },
    searchPromptConfig: { findUnique: async () => null },
    product: { findMany: async () => [{ id: 'p', name: '标题' }] },
    category: { findMany: async () => [] },
    catalogTranslation: {
      findMany: async () => [
        {
          resource: 'product:p',
          field: 'name',
          text: '手動',
          published: true,
          sourceVersion: 'legacy',
        },
      ],
    },
    translationWork: { findMany: async () => [] },
  } as never;
  const all = await inventory(db, 'ja-JP');
  const one = await inventory(db, 'ja-JP', {
    kind: 'product',
    scope: 'published',
    id: 'p',
    limit: 1,
  });
  expect(one.rows[0]).toMatchObject({
    revision: all.rows[0].revision,
    status: 'unverified',
    sourceLocale: 'zh-CN',
  });
});

test('live scans never use draft copy, and concurrent source edits invalidate the overlay', async () => {
  const { copyVersion } = await import('./translation-intents');
  const row = { id: 'p', name: '公开', description: null, shortDesc: null };
  const draft = {
    productId: 'p',
    original: copyVersion(row),
    name: '暂存',
    description: '',
    shortDesc: '',
  };
  const read = jest.fn().mockResolvedValue([draft]);
  const db = {
    product: { findMany: async () => [row] },
    productCopyDraft: { findMany: read },
    catalogTranslation: { findMany: async () => [] },
  };
  const scan = async (scope: 'preparation' | 'published') =>
    (
      await catalogPage(db as never, 'en-US', 'zh-CN', {
        kind: 'product',
        scope,
        id: 'p',
        limit: 1,
      })
    ).entries[0].original;
  expect(await scan('published')).toBe('公开');
  expect(read).not.toHaveBeenCalled();
  expect(await scan('preparation')).toBe('暂存');
  row.name = '其他人已改';
  expect(await scan('preparation')).toBe(row.name);
});
