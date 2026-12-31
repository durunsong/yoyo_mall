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
    /^(policy|payment):/.test(row.resource) &&
    (!row.published || row.text !== row.candidate)
  )
    return 'POLICY';
  return null;
}

// Coverage counts every populated source; only identity fields prevent a release.
const identity: Record<string, string> = {
  product: 'name',
  category: 'name',
  variant: 'name',
  attribute: 'value',
  page: 'title',
  prompt: 'label',
  settings: 'siteName',
  promotion: 'title',
};
export function missingIdentity(
  resource: string,
  selected: { field: string; text: string }[],
  live: {
    resource: string;
    field: string;
    published: boolean;
    text: string;
    status: string;
  }[],
) {
  if (resource.startsWith('notice:')) {
    return ['title', 'message'].some(name => {
      const next = selected.find(s => s.field === name);
      return next
        ? !next.text.trim()
        : !live.some(
            r =>
              r.resource === resource &&
              r.field === name &&
              r.published &&
              r.text.trim() &&
              r.status === 'published',
          );
    });
  }
  const field = identity[resource.split(':')[0]];
  if (!field || !selected.some(s => s.text.trim())) return false;
  const change = selected.find(s => s.field === field);
  if (change) return !change.text.trim();
  return !live.some(
    r =>
      r.resource === resource &&
      r.field === field &&
      r.published &&
      r.text.trim() &&
      r.status === 'published',
  );
}
export function automaticAlt(
  row: {
    resource: string;
    field: string;
    locale: string;
    locked: boolean;
    published: boolean;
  },
  enabled?: string,
) {
  return (
    row.resource.startsWith('image:') &&
    row.field === 'alt' &&
    !row.locked &&
    !row.published &&
    !!enabled
      ?.split(',')
      .map(s => s.trim())
      .includes(row.locale)
  );
}

// A size or model code identifies the SKU, not a translation to approve.
export function productReleaseField(
  row: Row & { field: string; original: string; status: string },
): 'approve' | 'blocked' | 'live' | 'original' | 'fallback' {
  if (isModelCode(row)) return 'original';
  if (
    row.candidate.trim() &&
    (!row.locked || row.origin === 'manual') &&
    !reviewFailure(row, row.review === 'approved' ? 'publish' : 'approve')
  )
    return 'approve';
  if (row.status === 'published' && row.published && row.text.trim())
    return 'live';
  return requiredIdentity(row) ? 'blocked' : 'fallback';
}

export function requiredIdentity(row: { resource: string; field: string }) {
  return identity[row.resource.split(':')[0]] === row.field;
}
export function isModelCode(row: { resource: string; original: string }) {
  const kind = row.resource.split(':')[0];
  return (
    (kind === 'attribute' || kind === 'variant') &&
    /^(?:X{0,3}[SL]|M|[A-Z0-9._/-]*\d[A-Z0-9._/-]*)$/.test(row.original)
  );
}
