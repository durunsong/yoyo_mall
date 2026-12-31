import { disposition, importRow } from './backfill';
test('backfill estimates separate covered copy from drafts, protected text, errors and unknown provenance', () => {
  const f = {
    resource: 'product:p',
    field: 'name',
    status: 'missing',
    text: '',
    candidate: '',
    published: false,
    required: true,
    locked: false,
    original: '短袖',
    sourceLocale: 'zh-CN',
    stale: false,
    origin: 'missing',
    pendingMachine: false,
  };
  expect(disposition(f)).toBe('missing');
  expect(
    disposition({ ...f, status: 'published', published: true, text: 'Shirt' }),
  ).toBe('published');
  expect(disposition({ ...f, sourceLocale: null })).toBe('unknown');
  expect(
    disposition({ ...f, status: 'unverified', text: 'legacy', locked: true }),
  ).toBe('unknown');
  expect(disposition({ ...f, candidate: 'Cotton', locked: true })).toBe(
    'candidate',
  );
  expect(disposition({ ...f, locked: true })).toBe('protected');
  expect(disposition(f, 'failed')).toBe('failed');
  expect(disposition(f, 'running')).toBe('queued');
  expect(
    disposition({
      ...f,
      original: 'M',
      resource: 'attribute:1',
      field: 'value',
    }),
  ).toBe('excluded');
});
test('a translation file is not an authorization to publish or alter pricing', () => {
  const line = {
    kind: 'product',
    id: 'p',
    locale: 'ja-JP',
    key: 'a'.repeat(64),
    revision: 'b'.repeat(64),
    sourceVersion: 'c'.repeat(64),
    original: '书',
    text: '本',
  };
  expect(importRow.safeParse(line).success).toBe(true);
  for (const x of [{ price: 5 }, { published: true }, { text: ' ' }])
    expect(importRow.safeParse({ ...line, ...x }).success).toBe(false);
});
