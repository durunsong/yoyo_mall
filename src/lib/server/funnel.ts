import { after } from 'next/server';
import { createHash } from 'node:crypto';
import { prisma } from '@/lib/prisma';
export const enabled = () => process.env.SHOPPING_ANALYTICS === '1';
export const eventKey = (...values: unknown[]) =>
  createHash('sha256').update(JSON.stringify(values)).digest('hex');
export async function quoteAccepted(
  visitId: string,
  attempt: string,
  orderId: string,
  currency: string,
  marketId?: string | null,
) {
  if (!enabled() || !visitId || !attempt) return;
  const checkout = await prisma.shoppingEvent.findFirst({
    where: {
      kind: 'checkout',
      visitId,
      attempt,
      currency,
      visit: { expiresAt: { gt: new Date() } },
    },
  });
  if (!checkout) return;
  const { device } = checkout;
  // A destination is known only after a quote was accepted. Never inspect the address.
  const destination =
    marketId &&
    (await prisma.marketConfig.findUnique({
      where: { id: marketId },
      select: { countryCode: true },
    }));
  const market = destination ? destination.countryCode : checkout.market;
  const products = [
    ...new Set(
      (
        await prisma.orderItem.findMany({
          where: { orderId },
          select: { productId: true },
        })
      ).flatMap(i => (i.productId ? [i.productId] : [])),
    ),
  ];
  const locale = checkout.locale;
  const campaign = checkout.market === market ? checkout.campaign : null;
  if (market !== checkout.market || products.length)
    await prisma.shoppingEvent.update({
      where: { key: checkout.key },
      data: { market, products, campaign },
    });
  await prisma.shoppingEvent.createMany({
    data: [
      {
        key: eventKey('quote', orderId),
        visitId,
        kind: 'quote',
        currency,
        market,
        device,
        source: 'checkout',
        locale,
        campaign,
        products,
        attempt,
      },
    ],
    skipDuplicates: true,
  });
  await settlement(orderId);
}
// Called only after the ledger transaction. Neither SDK parameters nor payment fields become event data.
export async function settlement(orderId: string) {
  if (!enabled()) return;
  const quote = await prisma.shoppingEvent.findUnique({
    where: { key: eventKey('quote', orderId) },
    include: { visit: true },
  });
  if (!quote || quote.visit.expiresAt <= new Date()) return;
  const paid = await prisma.payment.findFirst({
    where: {
      orderId,
      status: { in: ['COMPLETED', 'REFUNDED'] },
      receivedMinor: { not: null },
      paidAt: { not: null },
      currency: quote.currency,
    },
    select: {
      paidAt: true,
      refunds: {
        where: { state: 'SUCCEEDED', succeededAt: { not: null } },
        select: { id: true, succeededAt: true },
      },
    },
  });
  if (!paid?.paidAt) return;
  const { visitId, device, market, currency, attempt } = quote;
  const base = {
    visitId,
    device,
    market,
    currency,
    attempt,
    source: 'ledger',
    locale: quote.locale,
    campaign: quote.campaign,
    products: quote.products,
  };
  await prisma.shoppingEvent.createMany({
    data: [
      {
        ...base,
        key: eventKey('purchase', orderId),
        kind: 'purchase',
        at: paid.paidAt,
      },
      ...paid.refunds.map(r => ({
        ...base,
        key: eventKey('refund', r.id),
        kind: 'refund',
        at: r.succeededAt!,
      })),
    ],
    skipDuplicates: true,
  });
}

// Only schedule work after commit. Standalone jobs have no Next request lifecycle.
export function scheduleShopping(task: () => Promise<void>) {
  if (!enabled()) return;
  const run = () => task().catch(() => undefined);
  try {
    after(run);
  } catch {
    void run();
  }
}
