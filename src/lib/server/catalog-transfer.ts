import {
  catalogLanguages,
  catalogProtection,
  rememberCatalogEdit,
} from './translation-protection';
import { audit } from '@/lib/server/admin-audit';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import {
  collectFields,
  editableFields,
  sourceRevision,
  version,
} from './catalog-content';
import { recordChanges } from './translation-intents';
import { readRows, type TransferRow } from './catalog-template';
import { priceEdit } from './market-prices';
import { eligibleCurrency } from './sales-market';

type DB = Prisma.TransactionClient;
class FieldError extends Error {}
function reject(path: string): never {
  throw new FieldError(path);
}
const ordered = [{ sortOrder: 'asc' as const }, { id: 'asc' as const }];
async function snapshot(db: DB, id: string): Promise<TransferRow> {
  const p = await db.product.findUnique({
    where: { id },
    include: {
      images: { orderBy: ordered },
      variants: {
        orderBy: ordered,
        include: { attributes: { orderBy: { id: 'asc' } } },
      },
    },
  });
  if (!p) reject('key');
  const fields = collectFields('product', [Object.assign(p, { aliases: '' })]);
  const translations = await db.catalogTranslation.findMany({
    where: { resource: { in: [...new Set(fields.map(f => f.resource))] } },
    orderBy: [{ resource: 'asc' }, { field: 'asc' }, { locale: 'asc' }],
  });
  const prices = await db.marketPrice.findMany({
    where: {
      unit: {
        in: [`product:${id}`, ...p.variants.map(v => `variant:${v.id}`)],
      },
    },
    orderBy: [{ unit: 'asc' }, { currency: 'asc' }, { marketId: 'asc' }],
  });
  const base = (u: typeof p | (typeof p.variants)[number]) => ({
    name: u.name,
    sku: u.sku,
    price: u.price.toFixed(),
    comparePrice: u.comparePrice?.toFixed(),
  });
  return {
    key: id,
    operation: 'update',
    revision: version([
      p,
      translations,
      prices,
      await catalogProtection(
        db,
        fields.map(f => f.resource),
      ),
    ]),
    ...base(p),
    categoryId: p.categoryId,
    currency: p.currency,
    brand: p.brand ?? undefined,
    description: p.description ?? undefined,
    shortDesc: p.shortDesc ?? undefined,
    metaTitle: p.metaTitle ?? undefined,
    metaDesc: p.metaDesc ?? undefined,
    saleCountries: p.saleCountries,
    images: p.images.map(({ id, url, alt }) => ({
      id,
      url,
      alt: alt ?? undefined,
    })),
    variants: p.variants.map(v => ({
      ...base(v),
      id: v.id,
      isActive: v.isActive,
      imageId: v.imageId,
      attributes: v.attributes.map(({ id, name, value }) => ({
        id,
        name,
        value,
      })),
    })),
    translations: translations.map(
      ({ resource, field, locale, text, published }) => ({
        resource,
        field,
        locale: locale as 'en-US' | 'zh-CN',
        text,
        published,
      }),
    ),
    prices: prices.map(
      ({ unit, currency, marketId, price, comparePrice, enabled }) => ({
        unit,
        currency,
        marketId,
        price: price?.toFixed(),
        comparePrice: comparePrice?.toFixed(),
        enabled,
      }),
    ),
  };
}
export async function exportRows(ids: string[], operator: string) {
  const rows: TransferRow[] = [];
  for (const id of ids)
    rows.push(
      await prisma.$transaction(tx => snapshot(tx, id), {
        isolationLevel: 'RepeatableRead',
      }),
    );
  const batch = randomUUID();
  await prisma.$transaction(async db => {
    for (const row of rows) await audit(db, operator, 'export', row.key, batch);
  });
  return { version: 1 as const, batch, rows };
}

async function validate(db: DB, r: TransferRow) {
  const creating = r.operation === 'create';
  const old = creating ? null : await snapshot(db, r.key);
  if (old && old.revision !== r.revision) reject('revision');
  if (!(await db.category.findUnique({ where: { id: r.categoryId } })))
    reject('categoryId');
  if (
    r.saleCountries?.length &&
    (await db.marketConfig.count({
      where: { countryCode: { in: r.saleCountries }, salesEnabled: true },
    })) !== r.saleCountries.length
  )
    reject('saleCountries');
  if (old) {
    if (r.sku !== old.sku) reject('sku');
    if (r.currency !== old.currency) reject('currency');
    if (
      !r.comparePrice &&
      old.comparePrice &&
      Number(old.comparePrice) <= Number(r.price)
    )
      reject('comparePrice');
    if (
      r.images.length !== old.images.length ||
      r.images.some(i => !old.images.some(o => o.id === i.id))
    )
      reject('images');
    if (r.variants.length !== old.variants.length) reject('variants');
    for (const [i, v] of r.variants.entries()) {
      const prev = old.variants.find(o => o.id === v.id);
      if (!prev || prev.sku !== v.sku) reject(`variants.${i}.sku`);
      if (
        !v.comparePrice &&
        prev.comparePrice &&
        Number(prev.comparePrice) <= Number(v.price)
      )
        reject(`variants.${i}.comparePrice`);
      if (
        prev.attributes.length !== v.attributes.length ||
        v.attributes.some(a => !prev.attributes.some(o => o.id === a.id))
      )
        reject(`variants.${i}.attributes`);
    }
  } else {
    const skus = [r, ...r.variants].map(v => v.sku);
    const where = { sku: { in: skus, mode: 'insensitive' as const } };
    const hits = [
      ...(await db.product.findMany({ where, select: { sku: true } })),
      ...(await db.productVariant.findMany({ where, select: { sku: true } })),
    ];
    const i = skus.findIndex(s =>
      hits.some(h => s.toLowerCase() === h.sku.toLowerCase()),
    );
    if (i !== -1) reject(i ? `variants.${i - 1}.sku` : 'sku');
  }
  const markets = await db.marketConfig.findMany({
    where: { id: { in: r.prices.map(p => p.marketId) } },
    include: { shippingZones: true },
  });
  for (const [i, price] of r.prices.entries()) {
    const m = markets.find(m => m.id === price.marketId);
    if (!m || !eligibleCurrency(m, price.currency))
      reject(`prices.${i}.marketId`);
    const prev = old?.prices.find(
      o =>
        o.currency === price.currency &&
        o.unit === price.unit &&
        o.marketId === price.marketId,
    );
    price.price ??= prev?.price;
    price.comparePrice ??= prev?.comparePrice;
    if (
      !priceEdit.safeParse({
        ...price,
        price: price.price ?? null,
        comparePrice: price.comparePrice ?? null,
        productId: r.key,
        revision: 0,
      }).success
    )
      reject(`prices.${i}.price`);
  }
  return old;
}

async function apply(
  db: DB,
  r: TransferRow,
  old: TransferRow | null,
  operator: string,
) {
  const {
    brand,
    description,
    shortDesc,
    metaTitle,
    metaDesc,
    categoryId,
    name,
    sku,
    price,
    comparePrice,
    currency,
  } = r;
  const data = {
    brand,
    description,
    shortDesc,
    metaTitle,
    metaDesc,
    categoryId,
    name,
    sku,
    price,
    comparePrice,
    currency,
    saleCountries: r.saleCountries?.length ? r.saleCountries : undefined,
  };
  const before = old ? await editableFields(db, 'product', r.key) : [];
  const p = old
    ? await db.product.update({ where: { id: r.key }, data })
    : await db.product.create({
        data: {
          ...data,
          slug: randomUUID(),
          status: 'DRAFT',
          trackInventory: true,
          allowOutOfStock: false,
          inventory: { create: { quantity: 0 } },
        },
      });
  // File references are local to this product. Never use an imported id to address another product.
  const keys = new Map([[`product:${r.key}`, `product:${p.id}`]]);
  for (const [sortOrder, img] of r.images.entries()) {
    const data = { url: img.url, alt: img.alt, sortOrder };
    const item = old
      ? await db.productImage.update({
          where: { id: img.id, productId: p.id },
          data,
        })
      : await db.productImage.create({ data: { ...data, productId: p.id } });
    keys.set(`image:${img.id}`, `image:${item.id}`);
  }
  for (const [sortOrder, v] of r.variants.entries()) {
    const { name, sku, price, comparePrice, isActive } = v;
    const data = {
      name,
      sku,
      price,
      comparePrice,
      isActive,
      sortOrder,
      imageId: v.imageId ? keys.get('image:' + v.imageId)?.slice(6) : undefined,
    };
    const item = old
      ? await db.productVariant.update({
          where: { id: v.id, productId: p.id },
          data,
        })
      : await db.productVariant.create({
          data: {
            ...data,
            productId: p.id,
            inventory: { create: { quantity: 0 } },
          },
        });
    keys.set('variant:' + v.id, 'variant:' + item.id);
    for (const { id, name, value } of v.attributes) {
      const a = old
        ? await db.variantAttribute.update({
            where: { id, variantId: item.id },
            data: { name, value },
          })
        : await db.variantAttribute.create({
            data: { name, value, variantId: item.id },
          });
      keys.set('attribute:' + id, 'attribute:' + a.id);
    }
  }
  const fields = await editableFields(db, 'product', p.id);
  const languages = await catalogLanguages(db);
  const protectLive =
    p.status === 'PUBLISHED' &&
    (languages.some(l => l.source) ||
      !!(await db.productCopyDraft.findUnique({ where: { productId: p.id } })));
  if (
    protectLive &&
    (old?.categoryId !== p.categoryId ||
      before.length !== fields.length ||
      before.some(
        (f, i) =>
          f.resource !== fields[i].resource ||
          f.field !== fields[i].field ||
          f.original !== fields[i].original,
      ))
  )
    reject('review.copy');
  for (const t of r.translations) {
    if (!t.text) continue;
    const resource = keys.get(t.resource)!;
    const field = fields.find(
      f => f.resource === resource && f.field === t.field,
    );
    if (!field) reject('translations');
    const identity = { resource, field: t.field, locale: t.locale };
    const prev = old?.translations.find(
      o =>
        o.resource === resource && o.field === t.field && o.locale === t.locale,
    );
    if (
      prev?.text === t.text &&
      (t.published === undefined || prev.published === t.published)
    )
      continue;
    if (protectLive && (t.published || prev?.published)) reject('review.copy');
    const language = languages.find(l => l.code === t.locale);
    if (!language) reject('translations');
    const before = await db.catalogTranslation.findUnique({
      where: { resource_field_locale: identity },
    });
    const work = await db.translationWork.findUnique({
      where: { resource_field_locale: identity },
    });
    if (work?.draft || (work?.locked ?? Boolean(before?.text)))
      reject('translations.locked');
    const values = {
      text: t.text,
      published: t.published ?? false,
      source: false,
      sourceVersion: sourceRevision(field.original, language.source),
    };
    await rememberCatalogEdit(
      db,
      operator,
      { ...identity, ...values },
      before ?? undefined,
      'import',
    );
    await db.catalogTranslation.upsert({
      where: { resource_field_locale: identity },
      create: { ...identity, ...values },
      update: values,
    });
  }
  for (const a of r.prices) {
    const key = {
      marketId: a.marketId,
      currency: a.currency,
      unit: keys.get(a.unit)!,
    };
    const prev = old?.prices.find(
      o =>
        o.unit === a.unit &&
        o.marketId === a.marketId &&
        o.currency === a.currency,
    );
    if (
      prev &&
      prev.enabled === a.enabled &&
      prev.price === a.price &&
      prev.comparePrice === a.comparePrice
    )
      continue;
    const values = {
      price: a.price,
      comparePrice: a.comparePrice,
      enabled: a.enabled,
      operator,
    };
    await db.marketPrice.upsert({
      where: { marketId_currency_unit: key },
      create: { ...key, ...values, revision: 1 },
      update: { ...values, revision: { increment: 1 } },
    });
  }
  await recordChanges(db, p.id, operator, before, fields);
  return p.id;
}

type Result = {
  row: number;
  status: 'create' | 'update' | 'saved' | 'replayed' | 'error';
  productId?: string;
  error?: string;
};
export async function transfer(
  file: { batch: string; rows: unknown[] },
  operator: string,
  confirm: boolean,
) {
  const result: Result[] = [];
  for (const [i, { data, error }] of readRows(file.rows).entries()) {
    const row = i + 1;
    const failed = (reason: string) =>
      prisma.adminAudit.create({
        data: {
          operator,
          action: confirm ? 'import' : 'preview',
          objectId: file.batch,
          version: `row:${row}`,
          result: 'FAILED',
          reason,
        },
      });
    if (!data || error) {
      await failed('INVALID_INPUT');
      result.push({ row, status: 'error', error });
      continue;
    }
    try {
      const identity = { operator, batch: file.batch, key: data.key };
      const where = { operator_batch_key: identity };
      const digest = version(data);
      const outcome = await prisma.$transaction(
        async (db): Promise<Result> => {
          const receipt = await db.catalogTransfer.findUnique({ where });
          if (receipt?.productId) {
            if (receipt.digest !== digest) reject('batch');
            return { row, status: 'replayed', productId: receipt.productId };
          }
          if (confirm && receipt?.digest !== digest) reject('preview');
          const old = await validate(db, data);
          if (!confirm) {
            const values = { digest, created: !old };
            await db.catalogTransfer.upsert({
              where,
              create: { ...identity, ...values },
              update: values,
            });
            await audit(db, operator, 'preview', file.batch, `row:${row}`);
            return { row, status: data.operation };
          }
          const productId = await apply(db, data, old, operator);
          await audit(
            db,
            operator,
            `import.${data.operation}`,
            productId,
            `${file.batch}:${row}`,
          );
          await db.catalogTransfer.update({
            where: { ...where, digest, productId: null },
            data: { productId },
          });
          return { row, status: 'saved', productId };
        },
        { isolationLevel: 'Serializable', timeout: 15000 },
      );
      result.push(outcome);
    } catch (e) {
      if (e instanceof Error && 'status' in e && e.status === 403) throw e;
      await failed(e instanceof FieldError ? 'INVALID_INPUT' : 'CONFLICT');
      result.push({
        row,
        status: 'error',
        error: e instanceof FieldError ? e.message : 'conflict',
      });
    }
  }
  return result;
}

export async function verifyDraft(db: DB, productId: string) {
  if (
    !(await db.catalogTransfer.findFirst({
      where: { productId, created: true },
    }))
  )
    return;
  const p = await db.product.findUniqueOrThrow({
    where: { id: productId },
    include: { inventory: true, variants: { include: { inventory: true } } },
  });
  const items = p.variants.length ? p.variants.filter(v => v.isActive) : [p];
  if (
    !p.trackInventory ||
    p.allowOutOfStock ||
    !items.length ||
    items.some(
      v =>
        !v.sku.trim() ||
        !v.inventory ||
        v.inventory.quantity <= v.inventory.reservedQuantity,
    )
  )
    throw Error('CHECK_DRAFT');
}
