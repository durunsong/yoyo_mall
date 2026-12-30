import { coverage } from './coverage';
const base = {
  resource: 'product:p',
  field: 'name',
  locale: 'en-US' as const,
  original: '春',
  sourceVersion: '1',
  required: true,
  editor: '/admin/products',
  text: 'Spring',
  published: true,
  translatedFrom: '1',
};
const rows = [
  base,
  { ...base, field: 'description' },
  { ...base, field: 'shortDesc', text: '', published: false },
  { ...base, field: 'metaTitle', published: false },
];
it('counts only current live fields, not fallback, draft, optional fields or duplicates', () => {
  const result = coverage([
    ...rows,
    ...rows,
    { ...base, required: false, field: 'extra' },
  ]);
  expect(result).toMatchObject({ complete: 2, total: 4 });
  expect(result.rows.map(r => r.status)).toEqual([
    'published',
    'published',
    'missing',
    'draft',
    'published',
  ]);
  const changed = coverage([{ ...base, sourceVersion: '2' }, ...rows.slice(1)]);
  expect(changed.complete).toBe(1);
  expect(changed.rows[0].status).toBe('stale');
  expect(
    coverage([
      { ...base, sourceVersion: '2', translatedFrom: '2' },
      ...rows.slice(1),
    ]).complete,
  ).toBe(2);
});
it('does not infer a legacy source from language or the fallback text', () => {
  expect(
    coverage([{ ...base, translatedFrom: undefined }]).rows[0].status,
  ).toBe('unverified');
  expect(coverage([{ ...base, text: '  ' }]).complete).toBe(0);
  expect(
    coverage([{ ...base, review: 'pending' as const, published: false }])
      .rows[0].status,
  ).toBe('pending');
});
it('an abandoned candidate does not invalidate a newer verified live translation', () => {
  const report = coverage([
    { ...base, stale: true, candidate: 'Old copy', review: 'draft' },
  ]);
  expect(report.complete).toBe(1);
  expect(report.rows[0].review).toBe('stale');
});
