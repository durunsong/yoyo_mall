import { prisma } from '@/lib/prisma';
import { metrics } from '@/lib/funnel';
import { enabled, eventKey } from './funnel';
import { eligibleZone, marketOptions, eligibleCurrency } from './sales-market';
import { priceBooks } from './market-prices';
import { forSale } from './product-operations';
import type { CommerceReport } from './commerce-report';

const keys = [
  'market',
  'currency',
  'locale',
  'device',
  'source',
  'campaign',
] as const;
type Key = (typeof keys)[number];
type Dimensions = Partial<Record<Key, string | null>>;
const unknown = 'UNKNOWN';
export async function conversionReport(
  report: CommerceReport,
  params: URLSearchParams,
) {
  const at = { gte: new Date(report.from), lt: new Date(report.to) };
  const tracking = enabled();
  const [events, searches, returns, markets] = await Promise.all([
    tracking ? prisma.shoppingEvent.findMany({ where: { at } }) : [],
    tracking
      ? prisma.searchSubmission.findMany({
          where: { at },
          select: {
            term: true,
            market: true,
            currency: true,
            locale: true,
            device: true,
            campaign: true,
            hits: true,
            shown: true,
          },
        })
      : [],
    prisma.orderReturn.findMany({
      where: { stage: 'REQUESTED', createdAt: at },
      select: {
        item: {
          select: {
            productId: true,
            order: {
              select: {
                id: true,
                market: { select: { countryCode: true } },
                currency: true,
                orderNumber: true,
              },
            },
          },
        },
      },
    }),
    prisma.marketConfig.findMany({
      where: { salesEnabled: true },
      include: { shippingZones: true },
    }),
  ]);
  const product = params.get('productId');
  const filter = (d: Dimensions) =>
    keys.every(k => !params.get(k) || params.get(k) === (d[k] ?? unknown));
  const dimensions = (row: Dimensions) => ({
    ...row,
    source: row.campaign
      ? 'deals'
      : row.source === 'ledger'
        ? 'checkout'
        : row.source,
  });
  const observed = events.filter(
    e =>
      filter(dimensions(e)) &&
      (!product || e.productId === product || e.products.includes(product)),
  );
  const search = searches.filter(
    s =>
      filter(dimensions({ ...s, source: 'search' })) &&
      (!product || s.shown.includes(product)),
  );
  const index = new Map(events.map(e => [e.key, e]));
  const entries = report.groups.flatMap(g =>
    g.entries.map(e => ({ ...e, currency: g.currency })),
  );
  const lines = await prisma.orderItem.findMany({
    where: { orderId: { in: [...new Set(entries.map(e => e.orderId))] } },
    select: { orderId: true, productId: true, quantity: true },
  });
  const byOrder = new Map<string, typeof lines>();
  for (const line of lines) {
    const list = byOrder.get(line.orderId) ?? [];
    list.push(line);
    byOrder.set(line.orderId, list);
  }
  const ledger = new Map<
    string,
    {
      market: string;
      currency: string;
      received: number;
      refunded: number;
      units: number;
      orders: number;
      unknownSource: number;
      rows: { id: string; number: string; type: string; amount: number }[];
    }
  >();
  for (const e of entries) {
    const behavior = index.get(
      e.type === 'payment'
        ? eventKey('purchase', e.orderId)
        : eventKey('refund', e.id),
    );
    const market = e.country ?? unknown;
    const { currency } = e;
    const items = (byOrder.get(e.orderId) ?? []).filter(
      i => !product || i.productId === product,
    );
    if (
      (product && !items.length) ||
      !filter({ ...dimensions(behavior ?? {}), market, currency })
    )
      continue;
    const key = market + ':' + currency;
    const g = ledger.get(key) ?? {
      market,
      currency,
      received: 0,
      refunded: 0,
      orders: 0,
      units: 0,
      unknownSource: 0,
      rows: [] as {
        id: string;
        number: string;
        type: string;
        amount: number;
      }[],
    };
    if (e.type === 'payment') {
      g.received += e.amount;
      g.orders++;
      g.units += items.reduce((n, i) => n + i.quantity, 0);
    } else g.refunded += e.amount;
    if (!behavior) g.unknownSource++;
    g.rows.push({
      id: e.orderId,
      number: e.orderNumber,
      type: e.type,
      amount: e.amount,
    });
    ledger.set(key, g);
  }
  const issues: {
    kind: 'zero' | 'price' | 'lane' | 'return';
    market: string;
    currency: string;
    label: string;
    href: string;
  }[] = [];
  for (const s of search)
    if (!s.hits)
      issues.push({
        kind: 'zero',
        market: s.market,
        currency: s.currency ?? unknown,
        label: s.term,
        href: `/admin/products?view=translations&search=${encodeURIComponent(s.term)}`,
      });
  for (const { item } of returns) {
    const o = item.order;
    const market = o.market?.countryCode ?? unknown;
    if (
      filter({ market, currency: o.currency }) &&
      (!product || item.productId === product)
    )
      issues.push({
        kind: 'return',
        market,
        currency: o.currency,
        label: o.orderNumber,
        href: `/admin/orders/${o.id}`,
      });
  }
  for (const m of markets) {
    const market = m.countryCode;
    for (const currency of marketOptions(m).currencies) {
      if (!filter({ market, currency })) continue;
      if (!m.shippingZones.some(z => eligibleZone(m, z, currency))) {
        issues.push({
          market,
          currency,
          kind: 'lane',
          label: market,
          href: '/admin/settings',
        });
        continue;
      }
      if (!eligibleCurrency(m, currency)) continue;
      let cursor: string | undefined;
      do {
        const fields = {
          id: true,
          sku: true,
          price: true,
          comparePrice: true,
        } as const;
        const rows = await prisma.product.findMany({
          where: { ...forSale(market), id: product || undefined },
          orderBy: { id: 'asc' },
          take: 250,
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          select: {
            ...fields,
            currency: true,
            categoryId: true,
            category: { select: { slug: true, name: true } },
            variants: { where: { isActive: true }, select: fields },
          },
        });
        const { books } = await priceBooks(prisma, m, currency, rows);
        for (const row of rows) {
          const book = books.get(row.id);
          if (!book) continue;
          for (const unit of row.variants.length ? row.variants : [row]) {
            const quote =
              book[(unit === row ? 'product:' : 'variant:') + unit.id];
            if (quote && !quote.sellable && quote.reason !== 'NOT_FOR_SALE')
              issues.push({
                market,
                currency,
                kind: 'price',
                label: unit.sku,
                href: `/admin/products?id=${encodeURIComponent(row.id)}`,
              });
          }
        }
        cursor = rows.length === 250 ? rows.at(-1)?.id : undefined;
      } while (cursor);
    }
  }
  const values = keys.map(k => [
    k,
    [
      ...new Set([
        ...events.map(e => dimensions(e)[k] ?? unknown),
        ...searches.map(
          s => dimensions({ ...s, source: 'search' })[k] ?? unknown,
        ),
        ...(k === 'market'
          ? markets.map(m => m.countryCode)
          : k === 'currency'
            ? markets.flatMap(m => marketOptions(m).currencies)
            : []),
        unknown,
      ]),
    ].sort(),
  ]);
  return {
    tracking,
    disabled: report.disabled,
    options: Object.fromEntries(values) as Record<Key, string[]>,
    groups: metrics(observed),
    searches: search.length,
    zero: search.filter(s => !s.hits).length,
    ledger: [...ledger.values()],
    issues,
  };
}
