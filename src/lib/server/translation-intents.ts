import type { Prisma, ProductCopyDraft } from '@prisma/client';
import { directory } from '../i18n/publication';
import { allowedCopy } from '../i18n/draft-protection';
import {
  editableFields,
  sourceRevision,
  version,
  type CatalogField,
} from './catalog-content';

type DB = Prisma.TransactionClient;
type Copy = Pick<ProductCopyDraft, 'name' | 'shortDesc' | 'description'>;
export function copyVersion(row: {
  name: string;
  shortDesc: string | null;
  description: string | null;
}) {
  return version([row.name, row.shortDesc ?? '', row.description ?? '']);
}
export function withCopy(fields: CatalogField[], draft: Copy) {
  return fields.map(f =>
    f.resource.startsWith('product:') &&
    ['name', 'shortDesc', 'description'].includes(f.field)
      ? { ...f, original: draft[f.field as keyof Copy] }
      : f,
  );
}
export async function automaticTargets(db: DB) {
  const settings = await db.systemSettings.findUnique({
    where: { id: 'global' },
    select: { languageDirectory: true },
  });
  const registry = directory(settings?.languageDirectory);
  // Do not infer source language from the visitor, market or legacy bilingual defaults.
  return registry.editable.flatMap(({ code, source }) =>
    source && registry.targets(source).includes(code)
      ? [{ locale: code, source }]
      : [],
  );
}
export async function recordChanges(
  db: DB,
  productId: string,
  operator: string,
  before: CatalogField[] = [],
  after?: CatalogField[],
) {
  const targets = await automaticTargets(db);
  if (!targets.length) return;
  const prior = new Map(
    before.map(f => [`${f.resource}/${f.field}`, f.original]),
  );
  const changed = (
    after ?? (await editableFields(db, 'product', productId))
  ).filter(
    f =>
      f.original.trim() &&
      allowedCopy(f.resource.split(':')[0], f.field) &&
      prior.get(`${f.resource}/${f.field}`) !== f.original,
  );
  if (!changed.length) return;
  await db.translationIntent.createMany({
    data: targets.map(({ locale, source }) => ({
      productId,
      operator,
      locale,
      source,
      changes: Object.fromEntries(
        changed.map(f => [
          version([f.resource, f.field, locale]),
          sourceRevision(f.original, source),
        ]),
      ),
    })),
  });
  // Prisma 5 can acknowledge an interactive transaction even if a deferred
  // trigger aborts COMMIT. Check before acknowledging the document save.
  await db.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
}
