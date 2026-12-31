import { protect, allowedDraft, prepareCopy } from './draft-protection';
const input =
  '<b class="hero">IKEA BILLY acme 木架 case-oak {{size}} {count} %s</b>';
it('only passes masked copy and restores exact tokens, including the glossary, brand and SKU', () => {
  const field = protect(input, ['acme', 'case-oak']);
  expect(field.text).not.toMatch(/IKEA|BILLY|acme|case|size|count|%s|hero|<|>/);
  expect(field.restore(field.text.replace('木架', 'Shelf'))).toBe(
    input.replace('木架', 'Shelf'),
  );
  for (const bad of [
    field.text.replace('⟦1⟧', 'other'),
    field.text.replace('⟦2⟧', 'BILL'),
    field.text.replace('⟦5⟧', ''),
    field.text + '<script>',
    field.text + '⟦0⟧',
    field.text + '{extra}',
    field.text + '\n',
  ])
    expect(() => field.restore(bad)).toThrow();
});
it('policy assistance requires an identified approved source and the service scope', () => {
  const field = {
    resource: 'policy:store:help',
    field: '0',
    status: 'missing',
    required: true,
    candidate: '',
    published: false,
    text: '',
  };
  expect(allowedDraft(field)).toBe(false);
  expect(allowedDraft({ ...field, sourceLocale: 'zh-CN' })).toBe(true);
  expect(
    allowedDraft({
      ...field,
      resource: 'policy:GB:terms',
      sourceLocale: 'zh-CN',
    }),
  ).toBe(false);
});
it('only selects missing or outdated approved copy without a manual draft', () => {
  const f = {
    resource: 'product:p',
    field: 'name',
    status: 'missing',
    candidate: '',
    published: false,
    text: '',
    required: true,
  };
  expect(allowedDraft(f)).toBe(true);
  expect(
    allowedDraft({ ...f, status: 'stale', published: true, text: 'Live' }),
  ).toBe(true);
  for (const edit of [
    { field: 'sku' },
    { field: 'price' },
    { resource: 'user:p' },
    { candidate: 'manual' },
    { status: 'published' },
    { status: 'unverified' },
    { required: false },
    { status: 'stale', text: 'Draft' },
  ])
    expect(allowedDraft({ ...f, ...edit })).toBe(false);
});

it('prepares attribute values but never schedules a locked field', () => {
  const row = {
    resource: 'attribute:a',
    field: 'value',
    required: true,
    candidate: '',
    published: false,
    text: '',
    status: 'missing',
  };
  expect(allowedDraft(row)).toBe(true);
  expect(
    allowedDraft({
      ...row,
      resource: 'product:p',
      field: 'name',
      locked: true,
    }),
  ).toBe(false);
});

it('enforces protected structure, sizes, terms and models even after editing a candidate', () => {
  const original = '<a href="https://example.org">织物 X12 XL {count} 黑色</a>';
  const mask = protect(
    original,
    [],
    [
      { id: 1, term: '织物', target: '' },
      { id: 2, term: '黑色', target: 'Black' },
    ],
  );
  expect(mask.text).not.toMatch(/织物|X12|XL|count|黑色/);
  const text = mask.restore(mask.text);
  expect(text).toBe(original.replace('黑色', 'Black'));
  expect(mask.valid(text)).toBe(true);
  for (const token of [
    '织物',
    'X12',
    'XL',
    '{count}',
    'Black',
    'https://example.org',
  ])
    expect(mask.valid(text.replace(token, 'XX'))).toBe(false);
  expect(() =>
    protect(
      original,
      [],
      [
        { id: 8, term: '黑色', target: 'Dark' },
        { id: 9, term: '黑', target: 'Black' },
      ],
    ),
  ).toThrow('CONFLICT:8,9');
});

it('identifies partially overlapping rules instead of silently dropping one', () => {
  expect(() =>
    protect(
      '炭黑色',
      [],
      [
        { id: 4, term: '炭黑', target: 'Coal' },
        { id: 5, term: '黑色', target: 'Black' },
      ],
    ),
  ).toThrow('CONFLICT:4,5');
});

it('does not let a provider change single digits, fractional values or percentages', () => {
  const mask = protect('容量 5 升，升级 2.5%，现有 3 件', []);
  expect(mask.text).not.toContain('5');
  expect(mask.restore(mask.text)).toEqual('容量 5 升，升级 2.5%，现有 3 件');
  expect(() => mask.restore(mask.text + ' 7')).toThrow('FORMAT');
});

it('protects a digit-leading SKU as a whole, not just its prefix', () => {
  expect(protect('9X-WOOD', ['9X-WOOD']).text).toBe('⟦0⟧');
});

it('only refreshes unreviewed machine copy and skips sizes and model codes', () => {
  const row = {
    resource: 'variant:v',
    field: 'name',
    required: true,
    candidate: 'Blue',
    status: 'stale',
    origin: 'machine',
    stale: true,
    pendingMachine: true,
    original: '蓝色 XL',
    text: '',
    published: false,
  };
  expect(prepareCopy(row)).toBe(true);
  for (const change of [
    { original: 'XL' },
    { original: 'M-12' },
    { origin: 'manual' },
    { locked: true },
    { pendingMachine: false },
  ])
    expect(prepareCopy({ ...row, ...change }, true)).toBe(false);
  expect(prepareCopy({ ...row, stale: false })).toBe(false);
  expect(prepareCopy({ ...row, stale: false }, true)).toBe(true);
});
