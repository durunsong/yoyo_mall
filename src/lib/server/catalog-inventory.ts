import { copyVersion, withCopy } from './translation-intents';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import {
  collectFields,
  version,
  sourceRevision,
  type CatalogField,
} from './catalog-content';
import type { Field } from '../i18n/coverage';

const id = z.string().regex(/^[\w-]{1,128}$/);
const scan = z
  .object({
    kind: z.enum([
      'product',
      'category',
      'search',
      'merch',
      'service',
      'marketing',
      'notice',
    ]),
    scope: z.enum(['preparation', 'published']),
    id: id.optional(),
    after: id.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine(q => !(q.after && q.id));
export type Scan = z.infer<typeof scan>;
export function scanQuery(params: URLSearchParams) {
  const keys = ['kind', 'scope', 'id', 'after', 'limit'];
  if (!keys.some(k => params.has(k))) return undefined;
  return scan.parse(
    Object.fromEntries(
      keys.filter(k => params.has(k)).map(k => [k, params.get(k)]),
    ),
  );
}

// A provider declares its owner, editor and allowed text fields. Neither the
// browser nor a stored translation can nominate additional source fields.
export function describeFields(
  owner: { editor: string; kind: string; id: string },
  fields: Pick<
    CatalogField,
    'resource' | 'field' | 'label' | 'original' | 'context'
  >[],
  locale: string,
  source?: string,
): Field[] {
  return fields
    .filter(f => f.original.trim())
    .map(f => ({
      resource: f.resource,
      field: f.field,
      original: f.original,
      locale,
      owner: `${owner.kind}:${owner.id}`,
      editor: owner.editor,
      context: f.label,
      sourceLocale: source ?? null,
      sourceVersion: sourceRevision(f.original, source),
      required: true,
      risk: f.field === 'description' ? 'formatted' : 'plain',
      protectedTokens: ['brand', 'sku', 'variables'],
      text: '',
      published: false,
    }));
}
export const categoryCopy = {
  id: true,
  name: true,
  description: true,
} as const;
export function productCopy(active: boolean) {
  return {
    id: true,
    name: true,
    shortDesc: true,
    description: true,
    metaTitle: true,
    metaDesc: true,
    images: { select: { id: true, alt: true }, orderBy: { id: 'asc' } },
    variants: {
      where: { isActive: active ? true : undefined },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        name: true,
        attributes: {
          orderBy: { id: 'asc' },
          select: { id: true, name: true, value: true },
        },
      },
    },
  } as const;
}
export function liveProducts(now: Date): Prisma.ProductWhereInput {
  return {
    status: 'PUBLISHED',
    category: { isActive: true },
    AND: [
      { OR: [{ saleFrom: null }, { saleFrom: { lte: now } }] },
      { OR: [{ saleUntil: null }, { saleUntil: { gt: now } }] },
    ],
  };
}
export async function loadCatalogCopy(
  db: Prisma.TransactionClient,
  locale: string,
  entries: Field[],
) {
  const resources = [...new Set(entries.map(f => f.resource))];
  const values = resources.length
    ? await db.catalogTranslation.findMany({
        where: { locale, resource: { in: resources } },
      })
    : [];
  const byKey = new Map(values.map(t => [`${t.resource}/${t.field}`, t]));
  for (const f of entries) {
    const t = byKey.get(`${f.resource}/${f.field}`);
    if (!t) continue;
    f.text = t.text;
    f.published = t.published;
    // Preserve legacy text and never attest an unknown source on its behalf.
    f.translatedFrom =
      !/^[a-f0-9]{64}$/.test(t.sourceVersion) ||
      (t.sourceVersion === version(f.original) && f.sourceLocale)
        ? undefined
        : t.sourceVersion || undefined;
  }
  return entries;
}
export async function catalogPage(
  db: Prisma.TransactionClient,
  locale: string,
  source: string | undefined,
  q: Scan,
) {
  const kind = q.kind;
  if (
    kind === 'search' ||
    kind === 'merch' ||
    kind === 'service' ||
    kind === 'notice' ||
    kind === 'marketing'
  )
    throw Error('NOT_CATALOG');
  const live = q.scope === 'published';
  const range = { id: q.id ?? (q.after ? { gt: q.after } : undefined) };
  const page = {
    orderBy: { id: 'asc' },
    take: q.id ? 1 : q.limit + 1,
  } as const;
  const rows =
    q.kind === 'product'
      ? await db.product.findMany({
          ...page,
          where: {
            ...range,
            ...(live
              ? liveProducts(new Date())
              : { status: { not: 'ARCHIVED' } }),
          },
          select: productCopy(live),
        })
      : await db.category.findMany({
          ...page,
          where: { ...range, isActive: true },
          select: categoryCopy,
        });
  const roots = rows.slice(0, q.limit);
  const drafts =
    !live && q.kind === 'product'
      ? await db.productCopyDraft.findMany({
          where: { productId: { in: roots.map(row => row.id) } },
        })
      : [];
  const entries = roots.flatMap(row => {
    const fields = collectFields(kind, [row]);
    const draft = drafts.find(d => d.productId === row.id);
    return describeFields(
      { editor: '/admin/products', kind: q.kind, id: row.id },
      draft &&
        'shortDesc' in row &&
        draft.original ===
          copyVersion({
            ...row,
            shortDesc: typeof row.shortDesc === 'string' ? row.shortDesc : null,
          })
        ? withCopy(fields, draft)
        : fields,
      locale,
      source,
    );
  });
  await loadCatalogCopy(db, locale, entries);
  return {
    entries,
    scan: {
      ...q,
      roots: roots.map(r => r.id),
      next: rows.length > q.limit ? roots.at(-1)?.id : null,
    },
  };
}
