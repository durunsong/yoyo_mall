import { storefrontSettings } from '@/lib/server/storefront-locale';
import { prisma } from '@/lib/prisma';
import { verifiedPayment } from './verified-payment';
import { storefrontFields } from './storefront-fields';
export async function searchScores(
  ids: string[],
  sort: string,
  term: string,
  marketId?: string,
) {
  const scores = new Map<string, number>();
  if (!ids.length || !['sales', 'relevance'].includes(sort)) return scores;
  for (let offset = 0; offset < ids.length; offset += 500) {
    const batch = ids.slice(offset, offset + 500);
    if (sort === 'sales') {
      const sold = { productId: { in: batch } };
      const orders = await prisma.order.findMany({
        where: { marketId, items: { some: sold } },
        select: {
          currency: true,
          totalAmount: true,
          status: true,
          items: { where: sold, select: { productId: true, quantity: true } },
          payments: {
            where: { status: { in: ['COMPLETED', 'REFUNDED'] } },
            select: {
              currency: true,
              paidAt: true,
              receivedMinor: true,
              amount: true,
            },
          },
        },
      });
      for (const order of orders)
        if (verifiedPayment(order))
          for (const { productId, quantity } of order.items)
            if (productId)
              scores.set(productId, (scores.get(productId) ?? 0) + quantity);
    } else if (term) {
      const q = term.toLowerCase();
      const score = (id: string, name: string) => {
        const value = name.toLowerCase();
        scores.set(
          id,
          Math.max(
            scores.get(id) ?? 0,
            value === q
              ? 3
              : value.startsWith(q)
                ? 2
                : value.includes(q)
                  ? 1
                  : 0,
          ),
        );
      };
      for (const p of await prisma.product.findMany({
        where: { id: { in: batch } },
        select: { id: true, name: true },
      }))
        score(p.id, p.name);
      if (!(await storefrontFields()).catalogTranslations) continue;
      for (const t of await prisma.catalogTranslation.findMany({
        where: {
          resource: { in: batch.map(id => 'product:' + id) },
          locale: { in: (await storefrontSettings()).availableLanguages },
          field: { in: ['name', 'aliases'] },
          published: true,
          source: false,
        },
        select: { resource: true, text: true },
      }))
        score(t.resource.slice(8), t.text);
    }
  }
  return scores;
}
