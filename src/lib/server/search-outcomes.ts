import { localeCode } from '../i18n/publication';
import { liveOffer } from './visit-dimensions';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { publicTerm, summarizeSearch } from '../products/search-outcomes';
import { eventKey, enabled } from './funnel';
import { storefrontLocale, requestLanguage } from './storefront-locale';
import { catalogScope, priceFields } from './catalog-prices';
import { queryPublishedProducts } from './products';
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
const action = z.string().uuid();
const price = z.number().nonnegative().max(99999999.99).nullish();
const event = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('search'),
      device: z.enum(['mobile', 'desktop']).optional(),
      campaign: z
        .string()
        .regex(/^[A-Z0-9_-]{3,40}$/)
        .optional(),
      locale: localeCode.optional(),
      action,
      term: z.string().max(48),
      hits: z.number().int().nonnegative(),
      shown: z.array(id).max(100),
      filters: z
        .object({
          category: id.optional(),
          minPrice: price,
          maxPrice: price,
          inStock: z.boolean().optional(),
          limit: z.number().int().min(1).max(100),
          sortBy: z
            .enum(['price', 'name', 'createdAt', 'sales', 'relevance'])
            .optional(),
          sortOrder: z.enum(['asc', 'desc']).optional(),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('result-click'),
      action,
      search: action,
      productId: id,
    })
    .strict(),
]);
export async function acceptSearch(visitId: string, input: unknown) {
  const parsed = event.safeParse(input);
  if (!parsed.success) return 400;
  const row = parsed.data;
  const key = eventKey(visitId, row.kind, row.action);
  if (row.kind === 'result-click') {
    const submission = eventKey(visitId, 'search', row.search);
    if (
      !(await prisma.searchSubmission.findFirst({
        where: { key: submission, visitId, shown: { has: row.productId } },
      }))
    )
      return 400;
    await prisma.searchClick.createMany({
      data: [{ key, submission, productId: row.productId }],
      skipDuplicates: true,
    });
    return 204;
  }
  const term = publicTerm(row.term);
  if (!term || term !== row.term) return 400;
  if (
    await prisma.searchSubmission.findUnique({
      where: { key },
      select: { key: true },
    })
  )
    return 204;
  // Do not accept a claimed total or a product outside the successfully rendered result page.
  const { products, total, invalid } = await queryPublishedProducts(
    { ...row.filters, search: term, page: 1 },
    args => prisma.product.findMany({ ...args, select: priceFields }),
  );
  const shown = products.map(p => p.id);
  if (
    invalid ||
    total !== row.hits ||
    JSON.stringify(shown) !== JSON.stringify(row.shown)
  )
    return 409;
  const scope = await catalogScope();
  const market = scope?.market?.countryCode ?? 'GLOBAL';
  await prisma.searchSubmission.createMany({
    data: [
      {
        key,
        visitId,
        market,
        device: row.device,
        currency: scope?.market ? scope.currency : null,
        campaign: await liveOffer(row.campaign, market, scope?.currency),
        locale: await requestLanguage(
          await storefrontLocale(),
          null,
          row.locale,
        ),
        term,
        hits: total,
        shown,
      },
    ],
    skipDuplicates: true,
  });
  return 204;
}
export async function searchReport(from: Date, to: Date) {
  if (!enabled()) return null;
  const rows = await prisma.searchSubmission.findMany({
    where: { at: { gte: from, lt: to } },
    select: {
      key: true,
      term: true,
      locale: true,
      market: true,
      hits: true,
      _count: { select: { clicks: true } },
    },
  });
  return summarizeSearch(
    rows.map(({ _count, ...row }) => ({ ...row, clicks: _count.clicks })),
  );
}
