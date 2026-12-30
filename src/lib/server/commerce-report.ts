import { projectCurrency } from './reporting-currency';
import { prisma } from '@/lib/prisma';
import { verifiedPayment } from './verified-payment';

type Entry = {
  market: string|null; country: string|null;
  id: string;
  orderId: string;
  orderNumber: string;
  time: string;
  type: 'payment' | 'refund';
  amount: number;
};
type Product = { id: string; name: string; orders: number; units: number };
type Group = {
  currency: string;
  received: number;
  refunded: number;
  net: number;
  orders: number;
  units: number;
  shipped: number;
  delivered: number;
  products: Product[];
  entries: Entry[];
};
export type CommerceReport = {
  reporting?: Awaited<ReturnType<typeof projectCurrency>>;
  from: string;
  to: string;
  groups: Group[];
  unverified: number;
  exceptions: { orderId: string; orderNumber: string; kind: 'payment' | 'refund' }[];
  disabled: boolean;
};
export async function commerceReport(
  from: Date,
  to: Date,
  options?: { target:string; timeZone:string },
): Promise<CommerceReport> {
  const report: CommerceReport = {
    from: from.toISOString(),
    to: to.toISOString(),
    groups: [],
    unverified: 0,
    exceptions: [],
    disabled: process.env.PAUSE_COMMERCE_REPORT === '1',
  };
  if (report.disabled) return report;
  const range = { gte: from, lt: to };
  const orders = await prisma.order.findMany({
    where: {
      payments: {
        some: {
          status: { in: ['COMPLETED', 'REFUNDED'] },
          OR: [
            { paidAt: range },
            { paidAt: null },
            { receivedMinor: null },
            {
              refunds: {
                some: {
                  state: 'SUCCEEDED',
                  OR: [{ succeededAt: range }, { succeededAt: null }],
                },
              },
            },
          ],
        },
      },
    },
    select: {
      id: true,
      orderNumber: true,
      marketId:true,market:{ select:{ countryCode:true } },
      status: true,
      currency: true,
      totalAmount: true,
      shipments: { select: { shippedAt: true, deliveredAt: true } },
      items: {
        select: {
          productId: true,
          productSnapshot: true,
          quantity: true,
          product: { select: { name: true } },
        },
      },
      payments: {
        where: { status: { in: ['COMPLETED', 'REFUNDED'] } },
        select: {
          id: true,
          currency: true,
          amount: true,
          paidAt: true,
          receivedMinor: true,
          refunds: {
            where: { state: 'SUCCEEDED' },
            select: {
              id: true,
              amountMinor: true,
              currency: true,
              succeededAt: true,
            },
          },
        },
      },
    },
  });
  const groups = new Map<string, Group>();
  const products = new Map<string, Product>();
  for (const order of orders) {
    const p = order.payments[0];
    const currency = order.currency.toUpperCase();
    const amount = Number(p.receivedMinor);
    if (!p.paidAt || !verifiedPayment(order)) {
      report.exceptions.push({ orderId: order.id, orderNumber: order.orderNumber, kind: 'payment' });
      continue;
    }
    const g: Group = groups.get(currency) ?? {
      currency,
      received: 0,
      refunded: 0,
      net: 0,
      orders: 0,
      units: 0,
      shipped: 0,
      delivered: 0,
      products: [],
      entries: [],
    };
    const ref = { market:order.marketId,country:order.market?.countryCode??null,orderId: order.id, orderNumber: order.orderNumber };
    if (p.paidAt >= from && p.paidAt < to) {
      g.received += amount;
      g.orders++;
      g.entries.push({
        ...ref,
        id: p.id,
        time: p.paidAt.toISOString(),
        type: 'payment',
        amount,
      });
      if (order.shipments.some(row => row.shippedAt)) g.shipped++;
      if (order.shipments.some(row => row.deliveredAt)) g.delivered++;
      const counted = new Set<string>();
      for (const item of order.items) {
        g.units += item.quantity;
        if (!item.productId) continue;
        const key = currency + ':' + item.productId;
        const snapshot = item.productSnapshot;
        const name =
          snapshot &&
          typeof snapshot === 'object' &&
          !Array.isArray(snapshot) &&
          typeof snapshot.name === 'string'
            ? snapshot.name
            : (item.product?.name ?? item.productId);
        const product = products.get(key) ?? {
          id: item.productId,
          name,
          orders: 0,
          units: 0,
        };
        if (!products.has(key)) {
          products.set(key, product);
          g.products.push(product);
        }
        product.units += item.quantity;
        if (!counted.has(key)) product.orders++;
        counted.add(key);
      }
    }
    for (const refund of p.refunds) {
      if (!refund.succeededAt || refund.currency.toUpperCase() !== currency) {
        report.exceptions.push({ ...ref, kind: 'refund' });
        continue;
      }
      if (refund.succeededAt < from || refund.succeededAt >= to) continue;
      const amount = Number(refund.amountMinor);
      g.refunded += amount;
      g.entries.push({
        ...ref,
        id: refund.id,
        time: refund.succeededAt.toISOString(),
        amount,
        type: 'refund',
      });
    }
    if (!Number.isSafeInteger(g.refunded) || !Number.isSafeInteger(g.received))
      throw Error('Report total exceeds safe range');
    g.net = g.received - g.refunded;
    if (g.entries.length) groups.set(currency, g);
  }
  report.unverified = report.exceptions.length;
  report.groups = [...groups.values()].sort((a, b) =>
    a.currency.localeCompare(b.currency),
  );
  for (const g of report.groups) {
    g.products.sort((a, b) => b.units - a.units || a.id.localeCompare(b.id));
    g.entries.sort(
      (a, b) => a.time.localeCompare(b.time) || a.id.localeCompare(b.id),
    );
  }
  if(options)report.reporting=await projectCurrency(report,options);
  return report;
}
