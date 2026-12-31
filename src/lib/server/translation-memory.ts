import type { Prisma } from '@prisma/client';
import { protect } from '../i18n/draft-protection';
import { version } from './catalog-content';
import type { ReviewRow } from './translation-publish';

type DB = Prisma.TransactionClient;
type Input = Pick<
  ReviewRow,
  'resource' | 'field' | 'locale' | 'original' | 'sourceLocale'
>;
export const memoryEnabled = () =>
  process.env.YOYO_TRANSLATION_MEMORY !== 'off';
export async function policy(db: DB, row: Input) {
  const [kind, id] = row.resource.split(':');
  const productFields = {
    brand: true,
    sku: true,
    variants: { select: { sku: true } },
  } as const;
  const attribute =
    kind === 'attribute'
      ? await db.variantAttribute.findUniqueOrThrow({
          where: { id },
          select: {
            name: true,
            variant: { select: { product: { select: productFields } } },
          },
        })
      : null;
  const product =
    kind === 'product'
      ? await db.product.findUniqueOrThrow({
          where: { id },
          select: productFields,
        })
      : kind === 'image'
        ? (
            await db.productImage.findUniqueOrThrow({
              where: { id },
              select: { product: { select: productFields } },
            })
          ).product
        : kind === 'variant'
          ? (
              await db.productVariant.findUniqueOrThrow({
                where: { id },
                select: { product: { select: productFields } },
              })
            ).product
          : attribute?.variant.product;
  const rules = memoryEnabled()
    ? await db.translationTerm.findMany({
        where: { locale: row.locale },
        orderBy: { id: 'asc' },
      })
    : [];
  const offer = /^(mail|promotion)$/.test(kind)
    ? await db.coupon.findUnique({ where: { id }, select: { code: true } })
    : null;
  const mask = protect(
    row.original,
    product
      ? [product.brand ?? '', product.sku, ...product.variants.map(v => v.sku)]
      : offer
        ? [offer.code]
        : [],
    rules.filter(r => r.enabled),
  );
  // Never infer an unknown source from the current UI language.
  const key = version([
    'exact-v1',
    row.sourceLocale,
    row.locale,
    kind,
    row.field,
    attribute?.name,
    row.original,
    mask.parts,
    rules.map(r => [r.id, r.revision]),
  ]);
  return { key, mask, indexable: memoryEnabled() && !!row.sourceLocale };
}
export async function plan(db: DB, row: ReviewRow) {
  const input = await policy(db, row);
  const match = input.indexable
    ? await db.translationDecision.findFirst({
        where: { memoryKey: input.key, action: 'publish' },
        orderBy: { id: 'desc' },
      })
    : null;
  if (!match)
    return {
      ...input,
      reason: input.indexable ? 'MISS' : 'NO_POLICY',
      match: null,
    };
  const { resource, field, locale } = match;
  const current = await db.translationWork.findUnique({
    where: { resource_field_locale: { resource, field, locale } },
  });
  const live = await db.catalogTranslation.findUnique({
    where: { resource_field_locale: { resource, field, locale } },
  });
  const valid =
    live?.published &&
    live.text === match.text &&
    live.sourceVersion === match.sourceVersion &&
    current?.state === 'verified' &&
    current.verifiedSource === match.sourceVersion &&
    current.verifiedLive === version([match.text, true, match.sourceVersion]) &&
    input.mask.valid(match.text);
  return {
    ...input,
    reason: valid ? 'REVIEWED' : 'INVALID',
    match: valid ? match : null,
  };
}
export async function validatedPolicy(db: DB, row: Input, text: string) {
  try {
    const input = await policy(db, row);
    if (input.mask.valid(text)) return input;
  } catch (e) {
    if (!(e instanceof Error && /^(FORMAT|CONFLICT:)/.test(e.message))) throw e;
  }
  throw Object.assign(Error('FORMAT'), { status: 400 });
}
