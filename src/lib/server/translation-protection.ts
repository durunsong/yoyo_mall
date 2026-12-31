import type { CatalogTranslation, Prisma } from '@prisma/client';
import { version } from './catalog-content';
import { recordDecision } from './translation-publish';
import { directory } from '../i18n/publication';

type DB = Prisma.TransactionClient;
export async function catalogLanguages(db: DB) {
  const store = await db.systemSettings.findUnique({
    where: { id: 'global' },
    select: { languageDirectory: true },
  });
  return directory(store?.languageDirectory).editable;
}
export async function catalogProtection(
  db: DB,
  resources: string[],
  locale?: string,
) {
  return db.translationWork.findMany({
    where: { resource: { in: resources }, locale },
    select: {
      resource: true,
      field: true,
      locale: true,
      locked: true,
      revision: true,
      origin: true,
      draft: true,
    },
    orderBy: [{ resource: 'asc' }, { field: 'asc' }, { locale: 'asc' }],
  });
}
// Called inside the same serializable transaction as catalog writes and audit.
export async function rememberCatalogEdit(
  db: DB,
  operator: string,
  row: Omit<CatalogTranslation, 'updatedAt' | 'source'>,
  before: CatalogTranslation | undefined,
  origin: 'manual' | 'import',
) {
  const { resource, field, locale, sourceVersion, text, published } = row;
  const ref = { resource, field, locale };
  const key = version([resource, field, locale]);
  const decision = { ...ref, key, sourceVersion, origin };
  const work = await db.translationWork.findUnique({
    where: { resource_field_locale: ref },
  });
  if (before?.text && before.text !== text)
    await recordDecision(
      db,
      {
        ...decision,
        sourceVersion: before.sourceVersion,
        origin: work?.origin ?? 'legacy',
      },
      operator,
      before.published ? 'prior' : 'prior-draft',
      before.text,
    );
  if (work?.draft)
    await recordDecision(
      db,
      { ...decision, origin: work.origin, sourceVersion: work.sourceVersion },
      operator,
      'prior-draft',
      work.draft,
    );
  await recordDecision(
    db,
    decision,
    operator,
    !text ? 'clear' : published ? 'publish' : 'save',
    text,
  );
  const liveVersion = version([
    text,
    published,
    text ? sourceVersion : undefined,
  ]);
  const data = {
    operator,
    sourceVersion,
    liveVersion,
    preparationKey: null,
    locked: !!text,
    origin,
    state: published ? 'verified' : 'saved',
    draft: null,
    verifiedSource: null,
    verifiedLive: null,
  };
  await db.translationWork.upsert({
    where: { resource_field_locale: ref },
    create: { ...ref, ...data },
    update: { ...data, revision: { increment: 1 } },
  });
}
