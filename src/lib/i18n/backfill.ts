import { z } from 'zod';
import { prepareCopy, allowedCopy } from './draft-protection';
import { localeCode } from './publication';
export const moduleKind = z.enum([
  'product',
  'category',
  'search',
  'merch',
  'service',
  'marketing',
  'notice',
]);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
export const importRow = z
  .object({
    kind: moduleKind,
    id: z.string().regex(/^[\w-]{1,128}$/),
    locale: localeCode,
    key: hash,
    revision: hash,
    sourceVersion: hash,
    original: z.string().min(1).max(50000),
    text: z.string().trim().min(1).max(50000),
  })
  .strict();
export function disposition(
  row: Parameters<typeof prepareCopy>[0] & { sourceLocale?: string | null },
  state?: string,
) {
  if (!allowedCopy(row.resource.split(':')[0], row.field)) return 'excluded';
  if (row.status === 'published') return 'published';
  if (!row.sourceLocale || row.status === 'unverified') return 'unknown';
  if (row.candidate && !row.stale) return 'candidate';
  if (row.locked) return 'protected';
  if (!prepareCopy(row)) return 'excluded';
  if (state === 'running' || state === 'queued') return 'queued';
  if (state === 'failed') return 'failed';
  return row.stale || row.status === 'stale' ? 'stale' : 'missing';
}
