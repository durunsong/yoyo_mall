type Row = {
  locked?: boolean;
  origin?: string;
  candidate: string;
  review?: string;
  stale: boolean;
  resource: string;
  published: boolean;
  text: string;
};
export function reviewFailure(
  row: Row,
  action: 'approve' | 'reject' | 'publish',
) {
  if (action === 'publish' && row.locked && row.origin !== 'manual')
    return 'LOCKED';
  if (row.stale) return 'STALE';
  if (!row.candidate || !row.review || row.review === 'rejected')
    return 'REVIEW';
  if (action === 'publish' && row.review !== 'approved') return 'REVIEW';
  if (action === 'approve' && row.review === 'approved') return 'REVIEW';
  if (
    action !== 'reject' &&
    row.resource.startsWith('policy:') &&
    (!row.published || row.text !== row.candidate)
  )
    return 'POLICY';
  return null;
}
