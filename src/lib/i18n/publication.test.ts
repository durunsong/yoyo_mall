import {
  directory,
  validDirectory,
  resolveField,
  translationReport,
  type FieldInput,
} from './publication';
import { hasDictionaries, completeDictionary } from '../server/translations';

test('legacy stores start bilingual without inferring any resource language', () => {
  expect(directory(null, 'zh').defaultLanguage).toBe('zh-CN');
  expect(directory(null, 'en_US').available).toEqual(['zh-CN', 'en-US']);
});
test('directory rejects duplicates, a disabled default, partial dictionaries and an unsupported publication', async () => {
  const { entries } = directory(null, 'en-US');
  const draft = { code: 'fr-FR', state: 'draft' };
  const validate = (items: unknown[]) =>
    validDirectory(items, 'en-US', hasDictionaries);
  expect(await validate([...entries, draft])).toBe(true);
  expect(await validate([...entries, entries[0]])).toBe(false);
  expect(
    await validate([entries[0], { code: 'en-US', state: 'disabled' }]),
  ).toBe(false);
  expect(await validate([...entries, { ...draft, state: 'published' }])).toBe(
    false,
  );
  expect(
    await validDirectory(entries, 'en-US', async code => code !== 'zh-CN'),
  ).toBe(false);
  expect(completeDictionary({ a: { b: 'Hello' } }, { a: { b: '' } })).toBe(
    false,
  );
  expect(completeDictionary({ a: { b: 'Hello' } }, { a: {} })).toBe(false);
});
const field: FieldInput = {
  resource: 'item:1',
  field: 'title',
  target: 'en-US',
  fallback: 'zh-CN',
  version: '1',
  original: '原文',
  translations: {
    'zh-CN': { text: '默认', published: true },
    'en-US': { text: ' ', published: true },
  },
};
test('missing fields deduplicate by resource/field/target/version; re-publish invalidates the result', () => {
  expect(resolveField(field)).toMatchObject({
    value: '默认',
    language: 'zh-CN',
    version: '1',
    missing: true,
  });
  expect(
    translationReport([
      field,
      field,
      { ...field, version: '2' },
      { ...field, field: 'body' },
    ]).missing,
  ).toHaveLength(3);
  const published = {
    ...field,
    translations: { 'en-US': { text: 'Bookcase', published: true } },
  };
  expect(translationReport([field, published])).toMatchObject({
    missing: [],
    fields: [{ value: 'Bookcase', language: 'en-US', missing: false }],
  });
});
test('drafts are private, unknown originals stay unknown, policies require review and required fields block publication', () => {
  const source = {
    ...field,
    translations: { 'en-US': { text: 'Draft', published: false } },
  };
  expect(resolveField(source)).toMatchObject({
    value: '原文',
    language: null,
    missing: true,
  });
  expect(resolveField({ ...source, original: '' }).value).toBeNull();
  expect(
    translationReport([{ ...source, required: true, original: '' }]).blocked,
  ).toHaveLength(1);
  expect(resolveField({ ...field, policy: true }).value).toBeNull();
  expect(
    resolveField({ ...field, policy: true, originalApproved: true }).value,
  ).toBe('原文');
  expect(
    resolveField({
      ...field,
      policy: true,
      translations: {
        'en-US': { text: 'OK', published: true, approved: true },
      },
    }).value,
  ).toBe('OK');
});

test('a registered locale can be prepared privately and opened only when ready', async () => {
  const ja = {
    code: 'ja-JP',
    displayName: '日本語',
    source: 'zh-CN',
    fallback: 'en-US',
    autoTranslate: true,
    state: 'draft',
  };
  const raw = [
    ...directory(null).entries,
    ja,
    { code: 'fr-FR', state: 'draft' },
  ];
  expect(await validDirectory(raw, 'en-US', hasDictionaries)).toBe(true);
  expect(directory(raw).available).toEqual(['zh-CN', 'en-US']);
  expect(directory(raw).targets('zh-CN')).toEqual(['en-US', 'ja-JP']);
  expect(directory(raw).targets('en-US')).toEqual(['zh-CN']);
  ja.state = 'published';
  expect(await validDirectory(raw, 'ja-JP', hasDictionaries)).toBe(false);
  expect(await validDirectory(raw, 'ja-JP', async () => true)).toBe(true);
  expect(directory(raw, 'ja-JP').defaultLanguage).toBe('ja-JP');
  expect(directory(raw).names['ja-JP']).toBe('日本語');
  ja.state = 'disabled';
  expect(directory(raw, 'ja-JP').defaultLanguage).toBe('en-US');
  expect(directory(raw).targets('zh-CN')).toEqual(['en-US']);
});

test('directory rejects unknown references, non-languages, alias collisions and fallback cycles', async () => {
  const items = directory(null).entries;
  for (const invalid of [
    [{ code: 'ja-JP', source: 'fr-FR' }],
    [{ code: 'xx-XX' }],
    [{ code: 'zh' }],
    [{ code: 'ja-JP', fallback: 'de-DE' }],
    [
      { code: 'ja-JP', fallback: 'fr-FR' },
      { code: 'fr-FR', fallback: 'ja-JP' },
    ],
  ]) {
    expect(
      await validDirectory(
        [...items, ...invalid.map(e => ({ ...e, state: 'draft' }))],
        'en-US',
        async () => true,
      ),
    ).toBe(false);
  }
  expect(
    directory(
      [
        { code: 'en', state: 'published' },
        { code: 'zh', state: 'published' },
      ],
      'zh',
    ).available,
  ).toEqual(['en-US', 'zh-CN']);
});

test('an obsolete draft never reopens a disabled language on read', () => {
  const before = [
    { code: 'zh-CN', state: 'published' },
    { code: 'en-US', state: 'disabled' },
    { code: 'xx-XX', state: 'draft' },
  ];
  expect(directory(before).available).toEqual(['zh-CN']);
  expect(directory(before).entries).toEqual(before);
});

test('two markets sharing English require only one translation and never the original', () => {
  const markets = [
    { country: 'US', locale: 'en-US' },
    { country: 'CA', locale: 'en-US' },
  ];
  const store = directory(null, 'en-US');
  expect(markets.every(m => store.available.includes(m.locale))).toBe(true);
  expect(store.targets('zh')).toEqual(['en-US']);
  expect(store.targets('de-DE')).toEqual([]);
});
