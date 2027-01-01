import { storefrontSettings } from '@/lib/server/storefront-locale';
import { searchScores } from './search-ranking';
import { forSale } from '@/lib/server/product-operations';
import { catalogScope, project, projectRows, rankedRows, type CatalogView, type Projected, type Scope } from './catalog-prices';
import { localizeCatalog } from '@/lib/server/localize-catalog';
import 'server-only';
import { matchingAlias } from '@/lib/products/prompts';
import { storefrontPrompts } from './search-prompts';
import { published, reviewStats } from './reviews';

import { optionQuery, productOptions } from './variants';
import { Prisma } from '@prisma/client';
import { storefrontFields } from '@/lib/server/storefront-fields';
import { prisma } from '@/lib/prisma';
import type { HomepageProduct, ProductDetailData } from '@/types/product';

async function homepageSelect() {
  const { product, variant } = await storefrontFields();
  return {
    ...product,
    category: { select: { id:true, name:true, slug:true } },
    variants: optionQuery(variant.imageId), _count: { select: { variants: true } },
    images: {
      orderBy: { sortOrder: 'asc' },
      select: { id: true, url: true, alt: true, sortOrder: true },
      take: 3,
    },
    inventory: {
      select: { quantity: true, reservedQuantity: true, lowStockThreshold: true },
    },
  } satisfies Prisma.ProductSelect;
}

async function detailSelect() {
  const { product, variant } = await storefrontFields();
  return {
    ...product,
    variants: optionQuery(variant.imageId),
    category: {
      select: { id: true, name: true, slug: true },
    },
    images: {
      orderBy: { sortOrder: 'asc' },
      select: { id: true, url: true, alt: true, sortOrder: true },
    },
    inventory: {
      select: { quantity: true, reservedQuantity: true, lowStockThreshold: true },
    },
    reviews: {
      where: published,
      include: {
        user: {
          select: { id: true, name: true, avatar: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    },
    _count: {
      select: { variants: true },
    },
  } satisfies Prisma.ProductSelect;
}

type RawHomepageProduct = Prisma.ProductGetPayload<{
  select: Awaited<ReturnType<typeof homepageSelect>>;
}>;

type RawProductDetail = Prisma.ProductGetPayload<{
  select: Awaited<ReturnType<typeof detailSelect>>;
}>;

export interface ProductListQuery {
  minPrice?: number | null;
  maxPrice?: number | null;
  inStock?: boolean;
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  sortBy?: 'name' | 'price' | 'createdAt' | 'sales' | 'relevance';
  sortOrder?: 'asc' | 'desc';
}

export interface ProductListPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface ProductListResult {
  status: 'ready' | 'invalid-category' | 'error';
  products: HomepageProduct[];
  pagination: ProductListPagination;
  appliedFilters: {
    search?: string;
    category?: string;
    sortBy?: ProductListQuery['sortBy'];
    sortOrder?: ProductListQuery['sortOrder'];
  };
}

async function mapCards(products: RawHomepageProduct[], view?: CatalogView) {
  const [, stats] = await Promise.all([
    localizeCatalog('product', products, prisma, view?.language),
    reviewStats(products.map(product => product.id)),
  ]);
  return products.map(product => mapHomepageProduct(product, stats.get(product.id)!));
}

function mapHomepageProduct(product: RawHomepageProduct, stats: {averageRating: number; totalReviews: number}): HomepageProduct {
  const availableQuantity = product.inventory
    ? Math.max(0, product.inventory.quantity - product.inventory.reservedQuantity)
    : 0;

  const { variants, requiresVariant } = productOptions(product);
  const inStock = requiresVariant ? variants.some(v => v.inStock) : !product.trackInventory || product.allowOutOfStock || availableQuantity > 0;

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    price: Number(product.price),
    requiresVariant,
    originalPrice: product.comparePrice ? Number(product.comparePrice) : undefined,
    currency: product.currency,
    shortDesc: product.shortDesc,
    image: product.images[0]?.url,
    images: product.images,
    rating: stats.averageRating,
    reviews: stats.totalReviews,
    inStock,
    availableQuantity,
    allowOutOfStock: product.allowOutOfStock,
    tags: product.tags,
    originCountry: product.originCountry ?? undefined,
    hsCode: product.hsCode ?? undefined,
    materials: product.materials ?? [],
    netWeight: product.netWeight ? Number(product.netWeight) : undefined,
    volumetricWeight: product.volumetricWeight ? Number(product.volumetricWeight) : undefined,
  };
}

export function availableProducts(): Prisma.ProductWhereInput {
  return {
      OR: [
        { variants: { none: {} }, OR: [
          { trackInventory: false }, { allowOutOfStock: true }, { inventory: { quantity: { gt: prisma.inventory.fields.reservedQuantity } } },
        ] },
        { variants: { some: { isActive: true } }, OR: [
          { trackInventory: false }, { allowOutOfStock: true },
          { variants: { some: { isActive: true, inventory: { quantity: { gt: prisma.inventory.fields.reservedQuantity } } } } },
        ] },
      ],
  };
}

async function marketCards(
  scope: NonNullable<Scope>,
  limit: number,
  filter: Prisma.ProductWhereInput,
  deals = false,
  view?: CatalogView,
) {
  const rows = await rankedRows(
    scope,
    { ...forSale(scope?.market?.countryCode), category: { isActive: true }, ...filter },
    [{ createdAt: 'desc' }, { id: 'asc' }],
  );
  const selected = rows
    .filter(
      row => row.marketStock && (!deals || row.comparePrice?.gt(row.price)),
    )
    .slice(0, limit);
  const products = await prisma.product.findMany({
    where: { id: { in: selected.map(row => row.id) }, ...forSale(scope?.market?.countryCode) },
    select: await homepageSelect(),
  });
  const byId = new Map(products.map(row => [row.id, row]));
  return mapCards(
    selected.flatMap(row => {
      const product = byId.get(row.id);
      if (!product) return [];
      const projected = project(product, scope, row.marketPrices);
      return projected.marketStock ? [projected] : [];
    }), view,
  );
}

export async function getHomepageProducts(limit = 10, ids?: string[], view?: CatalogView): Promise<HomepageProduct[]> {
  const scope = view ? view.scope : await catalogScope();
  if (scope) return marketCards(scope, limit, ids ? { id: { in: ids } } : {}, false, view);
  const products = await prisma.product.findMany({
    where: {
      ...forSale(), category: { isActive: true },
      ...(ids && { id: { in: ids } }),
      ...availableProducts(),
    },
    select: await homepageSelect(),
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    take: limit,
  });
  return await mapCards(products, view);
}

export async function getDiscountedProducts(limit = 20): Promise<HomepageProduct[]> {
  try {
    const scope = await catalogScope();
    if (scope) return marketCards(scope, limit, {}, true);
    const products = await prisma.product.findMany({
      where: {
        ...forSale(),
        comparePrice: {
          not: null,
        },
      },
      select: await homepageSelect(),
      orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
      take: limit * 2,
    });

    const discounted = products
      .filter((product) => {
        if (!product.comparePrice) return false;
        try {
          const compareValue = Number(product.comparePrice);
          const saleValue = Number(product.price);
          return compareValue > saleValue;
        } catch {
          return false;
        }
      })
      .slice(0, limit);

    return await mapCards(discounted);
  } catch (error) {
    console.warn('[catalog] Falling back to an empty deals product list:', error);
    return [];
  }
}

async function mapProductDetail(product: Projected<RawProductDetail>): Promise<ProductDetailData> {
  const availableQuantity = product.inventory
    ? Math.max(0, product.inventory.quantity - product.inventory.reservedQuantity)
    : 0;
  const lowStockThreshold = product.inventory?.lowStockThreshold ?? 10;
  const options = productOptions(product);
  const inStock = options.requiresVariant ? options.variants.some(v => v.inStock) : !product.trackInventory || product.allowOutOfStock || availableQuantity > 0;
  const isLowStock = !product.allowOutOfStock && availableQuantity > 0 && availableQuantity <= lowStockThreshold;
  const stats = (await reviewStats([product.id])).get(product.id)!;
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    metaTitle: product.metaTitle,
    metaDesc: product.metaDesc,
    description: product.description ?? null,
    shortDesc: product.shortDesc ?? null,
    priceUnavailable: product.priceUnavailable,
    marketKey: product.marketKey,
    // A fresh SSR quote invalidates mounted state without preventing same-market live updates.
    priceVersion: product.marketPrices && JSON.stringify(Object.entries(product.marketPrices).map(([unit, q]) =>
      q.sellable ? [unit, q.revision, q.versionId, q.amount, q.compareAmount] : [unit, q.reason])),
    ...options, trackInventory: product.trackInventory,
    sku: product.sku,
    price: product.priceUnavailable ? null : Number(product.price),
    comparePrice: product.comparePrice ? Number(product.comparePrice) : null,
    currency: product.currency,
    tags: product.tags,
    originCountry: product.originCountry ?? null,
    hsCode: product.hsCode ?? null,
    materials: product.materials ?? [],
    netWeight: product.netWeight ? Number(product.netWeight) : null,
    volumetricWeight: product.volumetricWeight ? Number(product.volumetricWeight) : null,
    packageDimensions: product.packageDimensions ?? null,
    compliance:
      product.compliance && typeof product.compliance === 'object' && !Array.isArray(product.compliance)
        ? (product.compliance as Record<string, unknown>)
        : null,
    category: product.category,
    images: product.images,
    inventory: product.inventory
      ? {
          quantity: product.inventory.quantity,
          reservedQuantity: product.inventory.reservedQuantity,
          lowStockThreshold,
        }
      : null,
    availableQuantity,
    allowOutOfStock: product.allowOutOfStock,
    inStock: product.marketStock ?? inStock,
    isLowStock,
    averageRating: stats.averageRating,
    reviewCount: stats.totalReviews,
    reviews: product.reviews.map((review) => ({
      id: review.id,
      rating: review.rating,
      title: review.title ?? null,
      content: review.content ?? null,
      user: {
        id: review.user?.id ?? 'anonymous',
        name: review.user?.name ?? 'Anonymous',
        avatar: review.user?.avatar ?? null,
      },
      createdAt: review.createdAt.toISOString(),
    })),
  };
}

export async function getProductDetail(productId: string): Promise<ProductDetailData | null> {
  const scope = await catalogScope();
  const product = await prisma.product.findUnique({
    where: { id: productId, ...forSale(scope?.market?.countryCode) },
    select: await detailSelect(),
  });
  if (!product) return null;
  const [priced] = await projectRows([product], scope);
  await localizeCatalog('product', [priced]);
  return mapProductDetail(priced);
}

export async function getRelatedProducts(options: {
  categoryId: string;
  excludeProductId: string;
  limit: number;
}): Promise<HomepageProduct[]> {
  try {
    const scope = await catalogScope();
    if (scope)
      return marketCards(scope, options.limit, {
        categoryId: options.categoryId,
        NOT: { id: options.excludeProductId },
      });
    const products = await prisma.product.findMany({
      where: {
        ...forSale(),
        categoryId: options.categoryId,
        NOT: { id: options.excludeProductId },
      },
      select: await homepageSelect(),
      orderBy: { createdAt: 'desc' },
      take: options.limit,
    });

    return await mapCards(products);
  } catch (error) {
    console.warn('[catalog] Falling back to an empty related product list:', error);
    return [];
  }
}

export async function resolveCategoryIds(categoryIdentifier: string) {
  const path = await prisma.catalogPath.findUnique({ where: { kind_segment: { kind: 'categories', segment: categoryIdentifier } } });
  if (!path) return [];
  const category = await prisma.category.findUnique({
    where: {
      isActive: true, id: path.resource,
    },
    select: { id: true },
  });

  if (!category) {
    return [];
  }

  const ids: string[] = [category.id];
  let currentLevel = [category.id];

  while (currentLevel.length > 0) {
    const children = await prisma.category.findMany({
      where: { isActive: true, parentId: { in: currentLevel }, id: { notIn: ids } },
      select: { id: true },
    });
    if (children.length === 0) {
      break;
    }
    const childIds = children.map((child) => child.id);
    ids.push(...childIds);
    currentLevel = childIds;
  }

  return ids;
}

// Match translation rows before pagination, not as a one-to-many join on product cards.
async function translatedIds(contains: string) {
  if (!(await storefrontFields()).catalogTranslations) return [];
  const prefix = 'product:';
  const rows = await prisma.catalogTranslation.findMany({
    where: {
      resource: { startsWith: prefix }, published: true, source: false,
      locale: { in: (await storefrontSettings()).availableLanguages },
      field: { in: ['name', 'description', 'shortDesc', 'aliases'] },
      text: { contains, mode: 'insensitive' },
    },
    distinct: ['resource'], select: { resource: true },
  });
  return rows.map(row => row.resource.slice(prefix.length));
}

async function textMatches(term: string): Promise<Prisma.ProductWhereInput[]> {
  // Prisma contains uses LIKE: keep user-supplied wildcards literal.
  const contains = term.replace(/[\\%_]/g, '\\$&');
  const match = { contains, mode: 'insensitive' as const };
  return [
    { name: match }, { shortDesc: match }, { description: match }, { tags: { has: term } },
    { sku: match }, { variants: { some: { isActive: true, sku: match } } },
    { id: { in: await translatedIds(contains) } },
  ];
}

export async function queryPublishedProducts<T extends Parameters<typeof project>[0]>(
  query: ProductListQuery & { status?: string },
  read: (args: Pick<Prisma.ProductFindManyArgs, 'where' | 'orderBy' | 'skip' | 'take'>) => Promise<T[]>,
  params?: URLSearchParams,
) {
  const scope = await catalogScope(params);
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.max(1, Math.min(100, query.limit ?? 10));
  const skip = (page - 1) * limit;
  const filters: Prisma.ProductWhereInput[] = [{ ...forSale(scope?.market?.countryCode), category: { isActive: true } }];
  let invalid = false;
  if (query.category && query.category !== 'all') {
    const ids = await resolveCategoryIds(query.category);
    invalid = ids.length === 0;
    filters.push({ categoryId: { in: ids } });
  }
  if (query.inStock) filters.push(availableProducts());
  if (!scope && (query.minPrice != null || query.maxPrice != null)) {
    filters.push({ price: { gte: query.minPrice ?? undefined, lte: query.maxPrice ?? undefined } });
  }
  const sortBy = query.sortBy ?? 'createdAt';
  const computed = sortBy === 'sales' || sortBy === 'relevance';
  const sortOrder = query.sortOrder ?? (sortBy === 'createdAt' || computed ? 'desc' : 'asc');
  const orderBy: Prisma.ProductOrderByWithRelationInput[] = computed ? [{ id: 'asc' }] : [{ [sortBy]: sortOrder }, { id: 'asc' }];
  if (query.status && query.status !== 'PUBLISHED') filters.push({ id: { in: [] } });
  const term = query.search?.trim();
  const exact: Prisma.ProductWhereInput = { OR: [
    { sku: { equals: term, mode: 'insensitive' } },
    { variants: { some: { isActive: true, sku: { equals: term, mode: 'insensitive' } } } },
  ] };
  if (term) {
    const alias = matchingAlias(await storefrontPrompts(), term, scope?.market?.countryCode);
    const conditions = await textMatches(term);
    // One explicit expansion only; a keyword is never interpreted as another alias.
    if (alias?.kind === 'product') conditions.push({ id: alias.target });
    if (alias?.kind === 'category') conditions.push({ categoryId: { in: await resolveCategoryIds(alias.target) } });
    if (alias?.kind === 'keyword') conditions.push(...await textMatches(alias.target));
    filters.push({ OR: conditions });
  }
  const where = { AND: filters };
  // Rank exact matches before slicing. Exclude them on every subsequent page.
  const ids = term ? (await prisma.product.findMany({ where: { AND: [where, exact] }, select: { id: true }, orderBy })).map(p => p.id) : [];
  if (computed && !scope) {
    const rows = await prisma.product.findMany({ where, select: { id: true }, orderBy });
    const scores = await searchScores(rows.map(r => r.id), sortBy, term ?? '');
    const exactIds = new Set(ids);
    rows.sort((a, b) => Number(exactIds.has(b.id)) - Number(exactIds.has(a.id)) ||
      ((scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0)) * (sortOrder === 'desc' ? 1 : -1));
    const pageIds = rows.slice(skip, skip + limit).map(r => r.id);
    const selected = await read({ where: { ...where, id: { in: pageIds } } });
    selected.sort((a,b) => pageIds.indexOf(a.id) - pageIds.indexOf(b.id));
    return { products: selected, total: rows.length, invalid, sortBy, sortOrder };
  }
  if (scope) {
    const candidates = await rankedRows(
      scope,
      where,
      sortBy === 'price' ? [{ id: 'asc' }] : orderBy,
    );
    const exactIds = new Set(ids);
    const ranked = candidates.filter(
      row =>
        (!query.inStock || row.marketStock) &&
        (query.minPrice == null || row.price.gte(query.minPrice)) &&
        (query.maxPrice == null || row.price.lte(query.maxPrice)),
    );
    const scores = await searchScores(ranked.map(r => r.id), sortBy, term ?? '', scope.market?.id);
    ranked.sort(
      (a, b) =>
        Number(exactIds.has(b.id)) - Number(exactIds.has(a.id)) ||
        ((scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0)) * (sortOrder === 'desc' ? 1 : -1) ||
        (sortBy === 'price'
          ? a.price.cmp(b.price) * (sortOrder === 'asc' ? 1 : -1)
          : 0),
    );
    const selected = ranked.slice(skip, skip + limit);
    const rows = await read({
      where: { ...where, id: { in: selected.map(row => row.id) } },
    });
    const byId = new Map(rows.map(row => [row.id, row]));
    const products = selected.flatMap(row => {
      const item = byId.get(row.id);
      if (!item) return [];
      const projected = project(item, scope, row.marketPrices);
      return projected.priceUnavailable ? [] : [projected];
    });
    return { products, total: ranked.length, invalid, sortBy, sortOrder };
  }
  const pinned = ids.slice(skip, skip + limit);
  const [matches, rest, total] = await Promise.all([
    pinned.length ? read({ where: { ...where, id: { in: pinned } }, orderBy }) : [],
    pinned.length === limit ? [] : read({
      where: ids.length ? { ...where, id: { notIn: ids } } : where,
      orderBy, skip: Math.max(0, skip - ids.length), take: limit - pinned.length,
    }),
    prisma.product.count({ where }),
  ]);
  return { products: [...matches, ...rest], total, invalid, sortBy, sortOrder };
}

export async function getProductList(query: ProductListQuery): Promise<ProductListResult> {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.max(1, Math.min(100, query.limit ?? 10));

  try {
    const select = await homepageSelect();
    const { products, total, invalid, sortBy, sortOrder } = await queryPublishedProducts(query,
      args => prisma.product.findMany({ ...args, select }));
    const pagination: ProductListPagination = {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      hasNext: page < Math.ceil(total / limit),
      hasPrev: page > 1,
    };

    return {
      status: invalid ? 'invalid-category' : 'ready',
      products: await mapCards(products),
      pagination,
      appliedFilters: {
        search: query.search,
        category: query.category,
        sortBy,
        sortOrder,
      },
    };
  } catch (error) {
    console.warn('[catalog] Product list unavailable', error instanceof Error ? error.name : 'Unknown');
    return {
      status: 'error', products: [],
      pagination: {
        page,
        limit,
        total: 0,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      },
      appliedFilters: {
        search: query.search,
        category: query.category,
        sortBy: query.sortBy ?? 'createdAt',
        sortOrder: query.sortOrder ?? (query.sortBy === 'createdAt' || !query.sortBy ? 'desc' : 'asc'),
      },
    };
  }
}


