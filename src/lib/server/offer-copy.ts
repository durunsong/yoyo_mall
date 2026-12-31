import { Prisma, type Coupon, type OfferTemplate } from '@prisma/client';
import { promotion } from '../promotion';
import { isLocale, packagedLocale } from '../i18n/locale';
import { directory, type Entry } from '../i18n/publication';
import type { Field } from '../i18n/coverage';
import { version } from './catalog-content';
import { loadCatalogCopy } from './catalog-inventory';
import { template } from '../email/campaign-template';

type DB = Prisma.TransactionClient;
export const offerKind = /^(promotion|mail):/;
const select = {
  id: true,
  code: true,
  marketId: true,
  currency: true,
  type: true,
  value: true,
  minimumAmount: true,
  usageLimit: true,
  startsAt: true,
  expiresAt: true,
  promotion: true,
} as const;
type Offer = Pick<Coupon, keyof typeof select>;
// Never derive the source from sent messages, recipients, personal links or historical logs.
function describe(c: Offer, target: Entry, mail?: OfferTemplate) {
  const { source, code: locale } = target;
  const fields: Field[] = [];
  if (!isLocale(source) || isLocale(locale)) return fields;
  const src = promotion.parse(c.promotion)[source];
  const terms = [
    source,
    c.code,
    c.marketId,
    c.currency,
    c.type,
    String(c.value),
    String(c.minimumAmount),
    c.usageLimit,
    c.startsAt,
    c.expiresAt,
    c.promotion,
  ];
  function add(
    kind: string,
    field: string,
    original: string,
    revision?: number,
  ) {
    fields.push({
      resource: kind + ':' + c.id,
      owner: 'marketing:' + c.id,
      field,
      locale,
      sourceLocale: source,
      original,
      context: c.code + ' · ' + kind + ' · ' + field,
      editor: kind === 'mail' ? '/admin/email' : '/admin/promotions',
      sourceVersion: version([terms, revision, original]),
      required: true,
      published: false,
      text: '',
    });
  }
  for (const key of ['title', 'description', 'tag'] as const)
    add('promotion', key, src[key]);
  if (mail?.locale === source)
    for (const key of ['subject', 'body'] as const)
      add('mail', key, mail[key], mail.revision);
  return fields;
}
export async function marketingFields(
  db: DB,
  target: Entry,
  q?: { id?: string; after?: string; limit: number },
) {
  const offers = await db.coupon.findMany({
    where: {
      id: q?.id ?? (q?.after ? { gt: q.after } : undefined),
      promotion: { not: Prisma.DbNull },
      isActive: true,
      expiresAt: { gt: new Date() },
    },
    orderBy: { id: 'asc' },
    select,
    take: q ? q.limit + 1 : undefined,
  });
  const roots = offers.slice(0, q?.limit ?? offers.length).map(o => o.id);
  const mails = roots.length
    ? await db.offerTemplate.findMany({ where: { couponId: { in: roots } } })
    : [];
  const items = offers.slice(0, roots.length).flatMap(o =>
    describe(
      o,
      target,
      mails.find(m => m.couponId === o.id),
    ),
  );
  const fields = await loadCatalogCopy(db, target.code, items);
  return {
    fields,
    roots,
    next: offers.length > roots.length ? (roots.at(-1) ?? null) : null,
  };
}
function approved(rows: Field[], kind: string, id: string) {
  return Object.fromEntries(
    rows
      .filter(
        r =>
          r.resource === kind + ':' + id &&
          r.published &&
          r.sourceVersion === r.translatedFrom,
      )
      .map(r => [r.field, r.text]),
  );
}
export async function offerTexts(db: DB, offers: Offer[], locale: string) {
  const target = isLocale(locale)
    ? undefined
    : directory(
        (
          await db.systemSettings.findUnique({
            where: { id: 'global' },
            select: { languageDirectory: true },
          })
        )?.languageDirectory,
      ).editable.find(l => l.code === locale && l.state === 'published');
  const rows = target
    ? await loadCatalogCopy(
        db,
        locale,
        offers.flatMap(o => describe(o, target)),
      )
    : [];
  return offers.map(o => {
    const copy = approved(rows, 'promotion', o.id);
    return copy.title && copy.description && copy.tag
      ? { title: copy.title, tag: copy.tag, description: copy.description }
      : promotion.parse(o.promotion)[packagedLocale(locale)];
  });
}
export async function approvedMail(db: DB, c: Offer, target: Entry) {
  const source = await db.offerTemplate.findUnique({
    where: { couponId: c.id },
  });
  if (!source) return null;
  const rows = await loadCatalogCopy(
    db,
    target.code,
    describe(c, target, source),
  );
  const offer = approved(rows, 'promotion', c.id);
  const mail = template.safeParse(approved(rows, 'mail', c.id));
  if (!mail.success || !offer.title || !offer.tag || !offer.description)
    return null;
  const revisions = await db.catalogTranslation.findMany({
    where: {
      resource: { in: ['mail:' + c.id, 'promotion:' + c.id] },
      locale: target.code,
    },
    orderBy: [{ resource: 'asc' }, { field: 'asc' }],
    select: { updatedAt: true },
  });
  return {
    title: offer.title,
    copy: mail.data,
    revision: version([source.revision, rows, revisions]),
  };
}
