import { approvedMail } from './offer-copy';
import { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { isLocale } from '../i18n/locale';
import { directory } from '../i18n/publication';
import { campaign as rules } from '../promotion';
import {
  CampaignError,
  cleanBody,
  edition,
  languages,
  template,
  release,
  renderCampaign,
  type Edition,
} from '../email/campaign-template';
import { siteOrigin } from '../site-url';
import { audit } from './admin-audit';
import { audience, groupFilter } from './audiences';
import { version } from './catalog-content';
import { heldCount } from '../coupon';
import { eligibleCurrency } from './sales-market';
import {
  mailOrigin,
  testMailbox,
  deliver,
  checkReceipt,
} from './campaign-mailbox';
import { forSale } from './product-operations';
import { priceFields, project } from './catalog-prices';
import { priceBooks } from './market-prices';
import { createConverter } from './rate-policy';

type DB = Prisma.TransactionClient;
const serial = {
  isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
};
function fail(reason: string): never {
  throw new CampaignError(reason);
}
async function details(db: DB, input: Edition) {
  const [coupon, group, settings] = await Promise.all([
    db.coupon.findUnique({ where: { id: input.couponId }, include: heldCount }),
    db.audienceGroup.findUnique({ where: { id: input.groupId } }),
    db.systemSettings.findUnique({
      where: { id: 'global' },
      select: { languageDirectory: true, siteName: true, contactEmail: true },
    }),
  ]);
  if (!coupon || !group) fail('INVALID_SELECTION');
  const {
    marketId,
    currency,
    code,
    type,
    value,
    minimumAmount,
    usageLimit,
    isActive,
    startsAt,
    expiresAt,
    promotion,
  } = coupon;
  const parsed = rules.safeParse({
    marketId,
    currency,
    code,
    type,
    value: Number(value),
    minimumAmount: Number(minimumAmount),
    usageLimit,
    isActive,
    startsAt: startsAt?.toISOString(),
    expiresAt: expiresAt?.toISOString(),
    promotion,
    updatedAt: null,
  });
  const now = new Date();
  if (
    !parsed.success ||
    !marketId ||
    !currency ||
    !isActive ||
    !startsAt ||
    startsAt > now ||
    !expiresAt ||
    expiresAt <= now ||
    !usageLimit ||
    coupon.usageCount + coupon._count.redemptions >= usageLimit
  )
    fail('OFFER_UNAVAILABLE');
  const market = await db.marketConfig.findUnique({
    where: { id: marketId },
    include: { shippingZones: true },
  });
  const filter = groupFilter.parse(group.filter);
  if (
    !market ||
    !eligibleCurrency(market, currency) ||
    filter.country !== market.countryCode
  )
    fail('MARKET_MISMATCH');
  const products = await db.product.findMany({
    where: {
      id: { in: parsed.data.promotion.products },
      ...forSale(market.countryCode),
    },
    select: priceFields,
  });
  const convert = createConverter(db);
  const { books } = await priceBooks(db, market, currency, products, convert);
  if (
    !products.some(
      p =>
        project(p, { market, currency, convert }, books.get(p.id)).marketStock,
    )
  )
    fail('OFFER_UNAVAILABLE');
  const origin = testMailbox() ? mailOrigin : siteOrigin();
  if (!testMailbox() && !origin.startsWith('https://')) fail('SITE_URL');
  const site = settings?.siteName || 'Yobuy',
    contact =
      settings?.contactEmail || (testMailbox() ? 'shop@example.invalid' : '');
  if (!contact) fail('CONTACT_REQUIRED');
  const catalog = directory(settings?.languageDirectory);
  const extra = Object.keys(input.templates)
    .filter(l => !isLocale(l))
    .sort();
  const allowed = [...languages, ...extra].filter(
    l =>
      market.languages.includes(l) &&
      catalog.available.includes(l) &&
      (!filter.locale || filter.locale === l),
  );
  const titles: Record<string, string> = {
    'zh-CN': parsed.data.promotion['zh-CN'].title,
    'en-US': parsed.data.promotion['en-US'].title,
  };
  const bindings: string[] = [];
  for (const l of Object.keys(input.templates).sort()) {
    if (input.templates[l] && !allowed.includes(l))
      fail(l + ': LANGUAGE_MISMATCH');
    if (!isLocale(l)) {
      const entry = catalog.editable.find(e => e.code === l);
      const translated = entry && (await approvedMail(db, coupon, entry));
      if (
        !translated ||
        translated.copy.subject !== input.templates[l].subject ||
        translated.copy.body !== input.templates[l].body
      )
        fail(l + ': REVIEW_REQUIRED');
      titles[l] = translated.title;
      bindings.push(l, translated.revision);
    }
  }
  const stamp = version([
    parsed.data,
    group.id,
    group.revision,
    market.salesRevision,
    allowed,
    origin,
    site,
    contact,
    ...bindings,
  ]);
  const snapshot = release.parse({
    ...input,
    titles,
    amount: String(value) + (type === 'PERCENTAGE' ? '%' : ''),
    date: expiresAt.toISOString(),
    stamp,
    origin,
    site,
    contact,
    code,
    country: market.countryCode,
    currency,
  });
  return { snapshot, filter };
}
export async function prepare(operator: string, id: string, input: Edition) {
  for (const l of Object.keys(input.templates).sort()) {
    const template = input.templates[l];
    if (template) template.body = cleanBody(template.body);
  }
  return prisma.$transaction(async db => {
    const { snapshot, filter } = await details(db, input);
    const previews = Object.keys(input.templates).flatMap(l =>
      input.templates[l]
        ? [{ locale: l, ...renderCampaign(snapshot, l, snapshot.titles[l]) }]
        : [],
    );
    if (!previews.length) fail('TEMPLATE_REQUIRED');
    const { recipients } = await audience(db, filter);
    if (!recipients.length || recipients.length > 500)
      fail('AUDIENCE_1_TO_500');
    const targets = recipients.map(p => {
      if (!p.locale || !Object.hasOwn(input.templates, p.locale))
        fail(`${p.locale ?? 'unknown'}: TEMPLATE_REQUIRED`);
      return {
        customerId: p.id,
        subscriberId: p.subscriberId,
        locale: p.locale,
        addressKey: version(p.email),
      };
    });
    const usable = await db.newsletterSubscriber.count({
      where: {
        id: { in: targets.map(t => t.subscriberId) },
        unsubscribeToken: { not: null, notIn: [''] },
      },
    });
    if (usable !== targets.length) fail('UNSUBSCRIBE_REQUIRED');
    const prior = await db.newsletterCampaign.findUnique({ where: { id } });
    if (prior) {
      const r = release.parse(prior.release);
      if (
        prior.createdBy !== operator ||
        r.stamp !== snapshot.stamp ||
        version(r.templates) !== version(snapshot.templates)
      )
        fail('STALE');
      return { id, previews, count: prior.recipientCount };
    }
    await db.newsletterCampaign.create({
      data: {
        id,
        subject: previews[0].subject,
        content: previews[0].text,
        createdBy: operator,
        release: snapshot,
        recipientCount: targets.length,
        deliveries: { create: targets },
      },
    });
    await audit(db, operator, 'campaign-preview', id, targets.length);
    return { id, previews, count: targets.length };
  }, serial);
}
async function current(db: DB, id: string) {
  const row = await db.newsletterCampaign.findUniqueOrThrow({ where: { id } });
  const saved = release.parse(row.release);
  const live = await details(
    db,
    edition.parse({
      groupId: saved.groupId,
      couponId: saved.couponId,
      templates: saved.templates,
    }),
  );
  if (live.snapshot.stamp !== saved.stamp) fail('STALE');
  return { ...live, row };
}
export async function approve(operator: string, id: string) {
  return prisma.$transaction(async db => {
    const { row } = await current(db, id);
    if (!row.reviewedAt) {
      await db.newsletterCampaign.update({
        where: { id, reviewedAt: null },
        data: { reviewedAt: new Date(), reviewedBy: operator },
      });
      await audit(db, operator, 'campaign-review', id, row.recipientCount);
    }
    return { id };
  }, serial);
}
async function claim(
  operator: string,
  campaignId: string,
  id: string,
  attempt: number,
) {
  return prisma.$transaction(async db => {
    const { row, snapshot, filter } = await current(db, campaignId);
    if (!row.reviewedAt || !row.reviewedBy) fail('REVIEW_REQUIRED');
    const item = await db.campaignDelivery.findFirst({
      where: {
        id,
        campaignId,
        state: attempt ? 'FAILED' : 'READY',
        attempts: attempt,
      },
    });
    if (!item) return null;
    const [person] = (await audience(db, filter, [item.customerId])).recipients;
    const sub = await db.newsletterSubscriber.findUnique({
      where: { id: item.subscriberId },
      select: { unsubscribeToken: true },
    });
    const key = version([snapshot.couponId, item.addressKey]);
    const duplicate = await db.campaignDelivery.findUnique({
      where: { dispatchKey: key },
    });
    const { locale } = item;
    if (
      !person ||
      version(person.email) !== item.addressKey ||
      person.subscriberId !== item.subscriberId ||
      locale !== person.locale ||
      !Object.hasOwn(snapshot.templates, locale) ||
      !sub?.unsubscribeToken ||
      (duplicate && duplicate.id !== id)
    ) {
      await db.campaignDelivery.update({
        where: { id },
        data: { state: 'EXCLUDED' },
      });
      await audit(db, operator, 'campaign-exclude', id, attempt);
      return null;
    }
    const message = renderCampaign(
      snapshot,
      locale,
      snapshot.titles[locale],
      sub.unsubscribeToken,
    );
    // Commit the claim before the network call. A crash leaves an unknown outcome, never a retryable failure.
    await db.campaignDelivery.update({
      where: { id, attempts: attempt },
      data: { dispatchKey: key, state: 'UNKNOWN', attempts: { increment: 1 } },
    });
    await audit(db, operator, 'campaign-attempt', id, attempt + 1, 'PENDING');
    return { key, message: { ...message, to: person.email } };
  }, serial);
}
async function record(
  operator: string,
  id: string,
  attempts: number,
  state: string,
) {
  await prisma.$transaction(async db => {
    const updated = await db.campaignDelivery.updateMany({
      where: { id, attempts, state: 'UNKNOWN' },
      data: { state },
    });
    if (updated.count)
      await db.adminAudit.create({
        data: {
          operator,
          action: `campaign-${state.toLowerCase()}`,
          objectId: id,
          version: String(attempts),
          result:
            state === 'SENT'
              ? 'SUCCEEDED'
              : state === 'FAILED'
                ? 'FAILED'
                : 'PENDING',
        },
      });
  });
}
export async function dispatch(
  operator: string,
  campaignId: string,
  first: string | undefined,
  retry?: { id: string; attempt: number },
) {
  const campaign = await prisma.newsletterCampaign.findUniqueOrThrow({
    where: { id: campaignId },
    select: { reviewedAt: true, reviewedBy: true },
  });
  if (!campaign.reviewedAt || !campaign.reviewedBy) fail('REVIEW_REQUIRED');
  const items = retry
    ? [retry]
    : await prisma.campaignDelivery.findMany({
        where: { campaignId, state: 'READY' },
        select: { id: true },
        take: 25,
        orderBy: { id: 'asc' },
      });
  // A replay must not advance to the next 25 recipients.
  if (!retry && first !== items[0]?.id) return totals(campaignId);
  for (const item of items) {
    const attempt = retry?.attempt ?? 0;
    const job = await claim(operator, campaignId, item.id, attempt);
    if (!job) continue;
    const state = await deliver(job.key, job.message);
    await record(operator, item.id, attempt + 1, state);
  }
  return totals(campaignId);
}
export async function reconcile(
  operator: string,
  campaignId: string,
  id: string,
) {
  const item = await prisma.campaignDelivery.findFirstOrThrow({
    where: { id, campaignId },
  });
  if (
    item.state === 'UNKNOWN' &&
    item.dispatchKey &&
    (await checkReceipt(item.dispatchKey))
  )
    await record(operator, id, item.attempts, 'SENT');
  return totals(campaignId);
}
async function totals(id: string) {
  return prisma.$transaction(async db => {
    const rows = await db.campaignDelivery.findMany({
      where: { campaignId: id },
      select: { state: true },
    });
    const count = (state: string) => rows.filter(r => r.state === state).length;
    const pending = count('READY') + count('UNKNOWN');
    const status = pending ? 'SENDING' : count('FAILED') ? 'FAILED' : 'SENT';
    const result = await db.newsletterCampaign.update({
      where: { id },
      data: {
        status,
        successCount: count('SENT'),
        failureCount: count('FAILED'),
      },
    });
    if (status === 'SENT' && !result.sentAt)
      await db.newsletterCampaign.update({
        where: { id },
        data: { sentAt: new Date() },
      });
    return {
      id,
      status,
      pending,
      success: count('SENT'),
      failed: count('FAILED'),
      excluded: count('EXCLUDED'),
    };
  }, serial);
}
export async function campaignLogs() {
  const [offers, groups, rows] = await Promise.all([
    prisma.coupon.findMany({
      where: { promotion: { not: Prisma.DbNull }, isActive: true },
      select: { id: true, code: true, currency: true },
    }),
    prisma.audienceGroup.findMany({ select: { id: true, name: true } }),
    prisma.newsletterCampaign.findMany({
      where: { release: { not: Prisma.DbNull } },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        release: true,
        reviewedAt: true,
        subject: true,
        deliveries: {
          select: { id: true, state: true, locale: true, attempts: true },
          orderBy: { id: 'asc' },
        },
      },
    }),
  ]);
  return {
    offers,
    groups,
    rows: rows.map(({ release: raw, deliveries, ...row }) => {
      const snapshot = release.parse(raw);
      const { country, code, currency, templates, couponId, groupId } =
        snapshot;
      const previews = Object.keys(templates).flatMap(l =>
        templates[l]
          ? [{ locale: l, ...renderCampaign(snapshot, l, snapshot.titles[l]) }]
          : [],
      );
      const summary = Object.keys(templates)
        .map(locale => {
          const items = deliveries.filter(d => d.locale === locale);
          return {
            locale,
            total: items.length,
            counts: Object.fromEntries(
              ['READY', 'SENT', 'UNKNOWN', 'FAILED', 'EXCLUDED'].map(s => [
                s,
                items.filter(i => i.state === s).length,
              ]),
            ),
          };
        })
        .filter(s => s.total);
      return {
        ...row,
        country,
        code,
        currency,
        templates,
        couponId,
        groupId,
        summary,
        previews,
        first: deliveries.find(d => d.state === 'READY')?.id,
        issues: deliveries.filter(
          d => d.state === 'FAILED' || d.state === 'UNKNOWN',
        ),
      };
    }),
  };
}

// Only templates, never recipients or filled-in messages, are used as sources.
export async function mailOptions(couponId: string) {
  return prisma.$transaction(
    async db => {
      const coupon = await db.coupon.findUniqueOrThrow({
        where: { id: couponId },
      });
      const source = await db.offerTemplate.findUnique({ where: { couponId } });
      const published: Edition['templates'] = {};
      if (source && coupon.promotion && coupon.isActive && coupon.marketId) {
        const market = await db.marketConfig.findUnique({
          where: { id: coupon.marketId },
        });
        const entries = directory(
          (
            await db.systemSettings.findUnique({
              where: { id: 'global' },
              select: { languageDirectory: true },
            })
          )?.languageDirectory,
        ).editable;
        for (const entry of entries) {
          if (
            isLocale(entry.code) ||
            entry.source !== source.locale ||
            entry.state !== 'published' ||
            !market?.languages.includes(entry.code)
          )
            continue;
          const active = await approvedMail(db, coupon, entry);
          if (active) published[entry.code] = active.copy;
        }
      }
      return { source, published };
    },
    { isolationLevel: 'RepeatableRead' },
  );
}
export async function saveMailSource(
  operator: string,
  source: {
    couponId: string;
    locale: string;
    revision: number;
    body: string;
    subject: string;
  },
) {
  const { couponId, revision, locale } = source;
  const { subject, body } = template.parse({
    subject: source.subject,
    body: cleanBody(source.body),
  });
  if (/@|https?:|token=|\d{7}/i.test(subject + body)) fail('TEMPLATE_ONLY');
  const text = subject + ' ' + body;
  for (const key of [
    'title',
    'code',
    'amount',
    'currency',
    'date',
    'unsubscribe',
  ])
    if (text.split('{{' + key + '}}').length !== 2) fail('MISSING: ' + key);
  if (
    !body.includes('{{unsubscribe}}') ||
    /[{}]/.test(
      text.replace(
        /\{\{(title|code|amount|currency|date|unsubscribe)\}\}/g,
        '',
      ),
    )
  )
    fail('INVALID_VARIABLE');
  return prisma.$transaction(async db => {
    const coupon = await db.coupon.findUnique({ where: { id: couponId } });
    if (!coupon?.promotion) fail('INVALID_SELECTION');
    const data = { subject, body, locale };
    const saved = revision
      ? await db.offerTemplate.update({
          where: { couponId, revision },
          data: { ...data, revision: { increment: 1 } },
        })
      : await db.offerTemplate.create({ data: { couponId, ...data } });
    await audit(db, operator, 'campaign-source', couponId, saved.revision);
    return { revision: saved.revision };
  }, serial);
}
