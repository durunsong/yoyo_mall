import { reviewFailure, productReleaseField } from './review';
const row = {
  candidate: 'Oak',
  review: 'pending',
  stale: false,
  resource: 'product:p',
  published: true,
  text: 'Wood',
};
it('prevents unreviewed, rejected and stale candidates from crossing the release gate', () => {
  expect(reviewFailure(row, 'publish')).toBe('REVIEW');
  expect(reviewFailure({ ...row, review: 'rejected' }, 'approve')).toBe(
    'REVIEW',
  );
  expect(reviewFailure({ ...row, stale: true }, 'approve')).toBe('STALE');
  expect(reviewFailure(row, 'approve')).toBeNull();
  expect(reviewFailure({ ...row, review: 'approved' }, 'publish')).toBeNull();
});
it('requires a separate live business approval for the same policy copy', () => {
  const policy = { ...row, resource: 'policy:store:terms', review: 'approved' };
  expect(reviewFailure(policy, 'publish')).toBe('POLICY');
  expect(
    reviewFailure({ ...policy, published: false, text: 'Oak' }, 'publish'),
  ).toBe('POLICY');
  expect(reviewFailure({ ...policy, text: 'Oak' }, 'publish')).toBeNull();
});
it('requires an explicit unlock before a reviewed machine candidate can replace protected copy', () => {
  const machine = {
    ...row,
    review: 'approved',
    origin: 'machine',
    locked: true,
  };
  expect(reviewFailure(machine, 'publish')).toBe('LOCKED');
  expect(reviewFailure({ ...machine, locked: false }, 'publish')).toBeNull();
  expect(reviewFailure({ ...machine, origin: 'manual' }, 'publish')).toBeNull();
});
it('does not treat a payment promise as generic copy', () => {
  expect(
    reviewFailure(
      { ...row, resource: 'payment:card', review: 'approved' },
      'publish',
    ),
  ).toBe('POLICY');
});
import { automaticAlt, missingIdentity } from './review';
it('blocks missing and stale identity but not optional omissions or withdrawals', () => {
  const selected = [{ field: 'description', text: 'New' }];
  const live = { ...row, field: 'name', status: 'published' };
  expect(missingIdentity(row.resource, selected, [])).toBe(true);
  expect(
    missingIdentity(row.resource, selected, [{ ...live, status: 'stale' }]),
  ).toBe(true);
  expect(missingIdentity(row.resource, selected, [live])).toBe(false);
  expect(
    missingIdentity(row.resource, [{ field: 'name', text: 'New' }], []),
  ).toBe(false);
  expect(missingIdentity(row.resource, [{ field: 'name', text: '' }], [])).toBe(
    false,
  );
});
it('opts in only missing unlocked image alt for exact locales', () => {
  const sample = {
    resource: 'image:x',
    field: 'alt',
    locale: 'ja-JP',
    published: false,
    locked: false,
  };
  expect(automaticAlt(sample)).toBe(false);
  expect(automaticAlt(sample, 'ja-JP')).toBe(true);
  for (const patch of [
    { locked: true },
    { published: true },
    { resource: 'policy:x' },
    { field: 'name' },
    { locale: 'ja' },
  ])
    expect(automaticAlt({ ...sample, ...patch }, 'ja-JP')).toBe(false);
});

test('only a current reviewable translation or current live identity can ship; SKU sizes stay unchanged', () => {
  const name = {
    resource: 'product:a',
    field: 'name',
    original: '短袖',
    candidate: 'T-shirt',
    review: 'pending',
    stale: false,
    locked: false,
    origin: 'machine',
    text: '',
    published: false,
    status: 'pending',
  };
  expect(productReleaseField(name)).toBe('approve');
  for (const change of [
    { stale: true },
    { locked: true },
    { review: 'rejected' },
    { candidate: '' },
  ])
    expect(productReleaseField({ ...name, ...change })).toBe('blocked');
  expect(
    productReleaseField({
      ...name,
      candidate: '',
      status: 'published',
      published: true,
      text: 'Top',
    }),
  ).toBe('live');
  expect(
    productReleaseField({ ...name, field: 'metaTitle', candidate: '' }),
  ).toBe('fallback');
  expect(
    productReleaseField({
      ...name,
      resource: 'attribute:black',
      field: 'value',
      original: 'M',
    }),
  ).toBe('original');
  expect(
    productReleaseField({ ...name, resource: 'category:a', candidate: '' }),
  ).toBe('blocked');
});
