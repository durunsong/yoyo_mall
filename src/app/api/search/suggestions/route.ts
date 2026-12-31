import { storefrontSettings } from '@/lib/server/storefront-locale';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { presentPrompts } from '@/lib/products/prompts';
import { storefrontPrompts } from '@/lib/server/search-prompts';
import { catalogScope, rankedRows } from '@/lib/server/catalog-prices';
import { forSale } from '@/lib/server/product-operations';
import { localizeCatalog, shoppingLanguage } from '@/lib/server/localize-catalog';
import { availableProducts, resolveCategoryIds } from '@/lib/server/products';
import { storefrontLocale } from '@/lib/server/storefront-locale';

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const q = params.get('q')?.trim() ?? '';
  const recommend = params.get('mode') === 'recommend';
  const reply = (items: { href: string; label: string }[]) =>
    Response.json(
      { items },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  if (!recommend && (!q || q.length > 80)) return reply([]);
  const config = await storefrontPrompts();
  if (!recommend && !config.suggestions) return reply([]);
  const [scope, preferred] = await Promise.all([
    catalogScope(),
    storefrontLocale(),
  ]);
  const language = await shoppingLanguage(params.get('locale') ?? preferred);
  const locale = language.target;
  const country = scope?.market?.countryCode;
  const links = presentPrompts(
    config,
    locale,
    country,
    recommend ? 'recommend' : 'prefix',
    q,
  ).items;
  if (recommend && !links.length) return reply([]);
  const categories = new Map<string, string[]>();
  const productIds: string[] = [];
  for (const { href } of links) {
    if (href.startsWith('/products?category='))
      categories.set(
        href,
        await resolveCategoryIds(href.slice('/products?category='.length)),
      );
    if (href.startsWith('/products/'))
      productIds.push(href.slice('/products/'.length));
  }
  const conditions: Prisma.ProductWhereInput[] = [
    { id: { in: productIds } },
    { categoryId: { in: [...categories.values()].flat() } },
  ];
  if (!recommend) {
    const startsWith = q.replace(/[\\%_]/g, '\\$&');
    const match = { startsWith, mode: 'insensitive' as const };
    const names = await prisma.catalogTranslation.findMany({
      where: {
        published: true,
        source: false,
        field: { in: ['name', 'aliases'] },
        locale: { in: (await storefrontSettings()).availableLanguages },
        resource: { startsWith: 'product:' },
        text: match,
      },
      select: { resource: true },
    });
    conditions.push(
      { name: match },
      { sku: match },
      { variants: { some: { isActive: true, sku: match } } },
      { id: { in: names.map(t => t.resource.slice(8)) } },
    );
  }
  const where = {
    AND: [
      forSale(country),
      { category: { isActive: true } },
      availableProducts(),
      { OR: conditions },
    ],
  };
  const rows = scope
    ? (await rankedRows(scope, where)).filter(r => r.marketStock)
    : await prisma.product.findMany({
        where,
        select: { id: true, categoryId: true },
        orderBy: { id: 'asc' },
      });
  const byHref = new Map<string, string>();
  for (const { href, label } of links) {
    if (
      href.startsWith('/products/') &&
      !rows.some(r => href === `/products/${r.id}`)
    )
      continue;
    if (
      categories.has(href) &&
      !rows.some(r => categories.get(href)?.includes(r.categoryId))
    )
      continue;
    byHref.set(href, label);
  }
  if (!recommend) {
    const candidates = await prisma.product.findMany({
      where: {
        AND: [
          where,
          { id: { in: rows.map(r => r.id) } },
          { OR: conditions.slice(2) },
        ],
      },
      select: { id: true, name: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: 8,
    });
    await localizeCatalog('product', candidates, prisma, language);
    for (const { id, name } of candidates)
      if (!byHref.has(`/products/${id}`)) byHref.set(`/products/${id}`, name);
  }
  return reply(
    Array.from(byHref, ([href, label]) => ({ href, label })).slice(0, 8),
  );
}
