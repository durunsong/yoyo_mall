import { choose, decode, outbound, endpoints } from './translation-providers';
const rows = [
  { id: 'a', text: 'Hello' },
  { id: 'b', text: 'World' },
];
it('selects a single authorized strategy for eligible copy', () => {
  expect(choose('manual', 'product', 'name')).toBeNull();
  expect(choose('balanced', 'product', 'name')).toBe('fast');
  expect(choose('balanced', 'product', 'description')).toBe('refine');
  expect(choose('economy', 'product', 'description')).toBe('fast');
  expect(choose('refine', 'product', 'name')).toBe('refine');
  expect(choose('refine', 'order', 'name')).toBeNull();
  expect(choose('refine', 'product', 'sku')).toBeNull();
  expect(endpoints({})).toEqual({});
  expect(
    endpoints({
      YOYO_TRANSLATION_FAST_URL: 'https://example.invalid',
      YOYO_TRANSLATION_FAST_KEY: 'unused',
    }),
  ).toEqual({});
});
it('rejects sensitive inputs and builds only the approved wire fields', () => {
  const input = {
    source: 'zh-CN',
    target: 'en-US',
    context: 'product.name',
    rows,
    private: 'excluded',
  };
  expect(Object.keys(outbound(input)).sort()).toEqual([
    'context',
    'rows',
    'source',
    'target',
  ]);
  for (const text of [
    'example@example.invalid',
    '+1 212 555 1234',
    'Bearer forbidden',
    'a'.repeat(8001),
    '<b>bad</b>',
  ])
    expect(() => outbound({ ...input, rows: [{ id: 'a', text }] })).toThrow(
      'INPUT',
    );
});
it('matches reordered receipts by ID and rejects wrong locale, duplicates, missing or extra rows', () => {
  const reply = { target: 'en-US', rows: [rows[1], rows[0]], units: 8 };
  expect(decode(reply, 'en-US', rows)).toEqual({ rows, units: 8 });
  for (const bad of [
    { target: 'ja-JP' },
    { rows: rows.slice(1) },
    { rows: [rows[0], rows[0]] },
    { rows: [...rows, { id: 'c', text: 'extra' }] },
    { units: -1 },
    { debug: 'no' },
  ])
    expect(() => decode({ ...reply, ...bad }, 'en-US', rows)).toThrow('FORMAT');
});
