import type { Prisma } from '@prisma/client';
import { directory } from '../i18n/publication';
import { productReleaseField } from '../i18n/review';
import { audit } from './admin-audit';
import { version } from './catalog-content';
import { verifyDraft } from './catalog-transfer';
import { copyVersion } from './translation-intents';
import { inventory } from './translation-inventory';
import {
  FieldError,
  publishTranslation,
  recordDecision,
} from './translation-publish';

type DB = Prisma.TransactionClient;
async function registry(db: DB) {
  const settings = await db.systemSettings.findUnique({
    where: { id: 'global' },
    select: { languageDirectory: true, defaultLanguage: true },
  });
  return directory(settings?.languageDirectory, settings?.defaultLanguage);
}
// Old two-language shops without an explicit source can keep using their existing editor.
export async function guardLegacyRelease(db: DB, id?: string) {
  if (
    (await registry(db)).editable.some(e => e.source) ||
    (id && (await db.productCopyDraft.findUnique({ where: { productId: id } })))
  )
    throw Error('REVIEW_COPY');
}
async function loadProduct(db: DB, id: string) {
  const product = await db.product.findUniqueOrThrow({
    where: { id },
    include: {
      category: { select: { name: true, isActive: true } },
      inventory: true,
      variants: {
        orderBy: { id: 'asc' },
        include: { inventory: true, attributes: { select: { id: true } } },
      },
    },
  });
  const draft = await db.productCopyDraft.findUnique({
    where: { productId: id },
  });
  if (draft && draft.original !== copyVersion(product))
    throw new FieldError('STALE');
  const units = product.variants.length
    ? product.variants.filter(v => v.isActive)
    : [product];
  const now = new Date();
  if (
    product.status === 'ARCHIVED' ||
    !product.category.isActive ||
    !product.category.name.trim() ||
    !(draft ?? product).name.trim() ||
    !units.length ||
    units.some(v => !v.sku.trim() || !v.name.trim() || Number(v.price) <= 0) ||
    (product.trackInventory &&
      !product.allowOutOfStock &&
      units.every(
        v =>
          !v.inventory || v.inventory.quantity <= v.inventory.reservedQuantity,
      ))
  )
    throw new FieldError('CHECK_DRAFT');
  if (
    (product.saleFrom && product.saleFrom > now) ||
    (product.saleUntil && product.saleUntil <= now) ||
    (product.saleCountries.length &&
      (await db.marketConfig.count({
        where: {
          countryCode: { in: product.saleCountries },
          salesEnabled: true,
        },
      })) !== product.saleCountries.length)
  )
    throw new FieldError('MARKET');
  if (product.status === 'DRAFT') await verifyDraft(db, id);
  const languages = await registry(db);
  const sources = new Set(
    languages.editable.flatMap(e => (e.source ? [e.source] : [])),
  );
  const source =
    sources.size === 1 ? [...sources][0] : languages.defaultLanguage;
  if (
    !languages.available.includes(source) ||
    (sources.size && !sources.has(source))
  )
    throw new FieldError('LANGUAGE');
  // An explicit manual override in the source language would mask the saved draft.
  const sourceCopy = draft ?? product;
  const originals = new Map([
    ['name', sourceCopy.name],
    ['shortDesc', sourceCopy.shortDesc ?? ''],
    ['description', sourceCopy.description ?? ''],
  ]);
  const sourceRows = await db.catalogTranslation.findMany({
    where: {
      resource: 'product:' + id,
      locale: source,
      field: { in: [...originals.keys()] },
    },
  });
  if (
    sourceRows.some(
      r =>
        !r.source &&
        r.published &&
        r.text.trim() &&
        r.text !== originals.get(r.field),
    )
  )
    throw new FieldError('SOURCE_CONFLICT');
  const disabled = new Set(
    product.variants
      .filter(v => !v.isActive)
      .flatMap(v => [
        'variant:' + v.id,
        ...v.attributes.map(a => 'attribute:' + a.id),
      ]),
  );
  const revision = version([
    id,
    product.updatedAt,
    product.variants.map(v => [v.id, v.updatedAt, v.isActive]),
    product.categoryId,
    product.category.name,
    product.status,
    draft,
    source,
    sourceRows.sort((a, b) => a.field.localeCompare(b.field)),
  ]);
  return {
    product,
    draft,
    languages,
    source,
    disabled,
    revision,
    originals,
    sourceRows,
  };
}
type Snapshot = Awaited<ReturnType<typeof loadProduct>>;
async function group(db: DB, snapshot: Snapshot, locale: string) {
  const { product, disabled, source, languages } = snapshot;
  const entry = languages.editable.find(e => e.code === locale);
  if (!entry || locale === source || (entry.source && entry.source !== source))
    throw new FieldError('LANGUAGE');
  const fields = async (kind: 'product' | 'category', id: string) =>
    (await inventory(db, locale, { kind, id, scope: 'preparation', limit: 1 }))
      .rows;
  const rows = [
    ...(await fields('product', product.id)),
    ...(await fields('category', product.categoryId)),
  ].filter(r => !disabled.has(r.resource));
  const items = rows.map(row => ({ row, action: productReleaseField(row) }));
  const ready =
    entry.state === 'published' && !items.some(i => i.action === 'blocked');
  const revision = version(
    items.map(({ row, action }) => [row.key, row.revision, action]),
  );
  return { locale, items, revision, ready };
}
export async function previewProduct(db: DB, id: string) {
  const snapshot = await loadProduct(db, id);
  const { source, product, draft, languages, revision } = snapshot;
  const groups = [];
  for (const entry of languages.editable) {
    if (entry.code === source || (entry.source && entry.source !== source))
      continue;
    const { locale, items, revision, ready } = await group(
      db,
      snapshot,
      entry.code,
    );
    groups.push({
      locale,
      ready,
      revision,
      fields: items.map(({ row, action }) => ({
        label: row.context,
        original: row.original,
        action,
        value:
          action === 'approve'
            ? row.candidate
            : action === 'live'
              ? row.text
              : null,
      })),
    });
  }
  const { name, shortDesc, description } = draft ?? product;
  return { source, revision, name, shortDesc, description, groups };
}
export async function releaseProduct(
  db: DB,
  id: string,
  operator: string,
  command: { revision: string; groups: { locale: string; revision: string }[] },
) {
  const receipt = version(['product-release', id, operator, command]);
  if (await db.translationRefresh.findUnique({ where: { id: receipt } }))
    return receipt;
  const snapshot = await loadProduct(db, id);
  if (snapshot.revision !== command.revision) throw new FieldError('STALE');
  const locales = new Set<string>();
  const resources = new Set(['product:' + id]);
  for (const selected of command.groups) {
    if (locales.has(selected.locale)) throw new FieldError('LANGUAGE');
    locales.add(selected.locale);
    const { items, ready, revision } = await group(
      db,
      snapshot,
      selected.locale,
    );
    if (selected.revision !== revision) throw new FieldError('STALE');
    if (!ready) throw new FieldError('REQUIRED');
    for (const { row, action } of items) {
      if (action !== 'approve') continue;
      if (row.review !== 'approved')
        await recordDecision(db, row, operator, 'approve', row.candidate);
      await publishTranslation(db, row, operator, row.candidate);
      resources.add(row.resource);
    }
  }
  const { draft, source, product } = snapshot;
  const copy = draft
    ? {
        name: draft.name,
        shortDesc: draft.shortDesc,
        description: draft.description,
      }
    : {};
  await db.product.update({
    where: { id, updatedAt: product.updatedAt },
    data: { ...copy, status: 'PUBLISHED' },
  });
  // With a different store default, keep an explicit source mirror so fallback cannot eclipse it.
  if (source !== snapshot.languages.defaultLanguage) {
    for (const [field, text] of snapshot.originals) {
      const prior = snapshot.sourceRows.find(r => r.field === field);
      if (!text.trim() || (prior && !prior.source)) continue;
      const ref = { resource: 'product:' + id, field, locale: source };
      const value = {
        text,
        source: true,
        published: true,
        sourceVersion: version(text),
      };
      await db.catalogTranslation.upsert({
        where: { resource_field_locale: ref },
        create: { ...ref, ...value },
        update: value,
      });
    }
  }
  if (draft)
    await db.productCopyDraft.delete({
      where: { productId: id, revision: draft.revision },
    });
  await audit(db, operator, 'product.release', id, receipt);
  await db.translationRefresh.create({
    data: { id: receipt, locale: source, resources: [...resources] },
  });
  await db.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
  return receipt;
}
