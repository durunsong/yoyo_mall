import { reviewFailure } from './review';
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
