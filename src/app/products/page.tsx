import { cache } from 'react';
import { catalogPath } from '@/lib/i18n/locale';
import { localizedSEO } from '@/components/seo/seo-metadata';
import { catalogLanguages, siteLanguages } from '@/lib/server/public-index';
import { storedMarket } from '@/lib/server/shopping-preferences';
import { prisma } from '@/lib/prisma';
import { createTranslator } from '@/lib/i18n/dictionary';
import { headers } from 'next/headers';
import { storefrontLocale } from '@/lib/server/storefront-locale';
import { ProductsPageClient } from '@/components/products/product-list-client';
import { getProductList, type ProductListQuery } from '@/lib/server/products';
import { getActiveCategories } from '@/lib/server/categories';
import { getDictionaries } from '@/lib/server/translations';

export const dynamic = 'force-dynamic';
const DEFAULT_PAGE_SIZE = 10;

type ProductsSearchParams = Record<string, string | string[] | undefined>;

interface ProductsPageProps {
  searchParams?: Promise<ProductsSearchParams | undefined>;
}

function parseQuery(searchParams?: ProductsSearchParams): ProductListQuery {
  if (!searchParams) return {};

  const getParam = (key: string) => {
    const value = searchParams[key];
    return Array.isArray(value) ? value[0] : (value ?? undefined);
  };

  const pageParam = getParam('page');
  const limitParam = getParam('limit');

  const page = pageParam ? Number(pageParam) : undefined;
  const limit = limitParam ? Number(limitParam) : DEFAULT_PAGE_SIZE;

  const price = (field: string) => {
    const raw = getParam(field);
    return raw && /^\d{1,8}(\.\d{1,2})?$/.test(raw) ? Number(raw) : undefined;
  };
  const sort = getParam('sortBy');
  const direction = getParam('sortOrder');
  return {
    page:
      page && Number.isSafeInteger(page) && page > 0 && page <= 21474836
        ? page
        : 1,
    limit:
      Number.isInteger(limit) && limit > 0
        ? Math.min(100, limit)
        : DEFAULT_PAGE_SIZE,
    search: getParam('search')?.trim() || undefined,
    category: getParam('category') || undefined,
    minPrice: price('minPrice'),
    maxPrice: price('maxPrice'),
    inStock: getParam('inStock') === '1',
    sortBy:
      sort === 'sales' ||
      sort === 'relevance' ||
      sort === 'price' ||
      sort === 'name' ||
      sort === 'createdAt'
        ? sort
        : undefined,
    sortOrder:
      direction === 'asc' || direction === 'desc' ? direction : undefined,
  };
}

const load = cache(async (key: string) => {
  const resolvedSearchParams: ProductsSearchParams = JSON.parse(key);
  const query = parseQuery(resolvedSearchParams);
  const category = (await headers()).get('x-storefront-resource');
  if (category) query.category = decodeURIComponent(category);

  const locale = await storefrontLocale();

  const [productList, categories, dictionaries] = await Promise.all([
    getProductList(query),
    getActiveCategories().catch(() => null),
    getDictionaries(locale, ['product']),
  ]);

  return { query, productList, categories, dictionaries, locale };
});
async function listing({ searchParams }: ProductsPageProps) {
  const params = (await searchParams) ?? {};
  return { params, ...(await load(JSON.stringify(params))) };
}
export async function generateMetadata(props: ProductsPageProps) {
  const { query, locale, categories, params, dictionaries, productList } =
    await listing(props);
  const t = createTranslator(dictionaries.product);
  const category = categories?.find(
    c => c.slug === query.category || c.id === query.category,
  );
  const noindex =
    !categories ||
    productList.status !== 'ready' ||
    !!(await storedMarket()) ||
    Object.keys(params).some(
      key => key !== 'lang' && !(key === 'category' && category),
    );
  if (!category)
    return localizedSEO({
      locale,
      locales: await siteLanguages(),
      noindex,
      title: t('productList'),
      description: t('discoverProducts'),
      path: l => catalogPath(l, 'products'),
    });
  const resource = 'category:' + category.id;
  const [original, langs] = await Promise.all([
    prisma.category.findUnique({
      where: { id: category.id },
      select: { name: true, image: true },
    }),
    catalogLanguages([resource]),
  ]);
  return localizedSEO({
    locale,
    locales: original ? langs(resource, original.name) : [],
    noindex,
    title: category.name,
    description: category.description || category.name,
    image: original?.image ?? undefined,
    path: l => catalogPath(l, 'categories', category),
  });
}
export default async function ProductsPage(props: ProductsPageProps) {
  const { query, productList, categories, dictionaries } = await listing(props);
  return (
    <ProductsPageClient
      initialProducts={productList.products}
      initialPagination={productList.pagination}
      categories={categories ?? []}
      status={categories ? productList.status : 'error'}
      initialQuery={{
        ...query,
        page: productList.pagination.page,
        limit: productList.pagination.limit,
        search: query.search,
        category: query.category ?? 'all',
        sortBy: productList.appliedFilters.sortBy,
        sortOrder: productList.appliedFilters.sortOrder,
      }}
      translations={dictionaries.product}
    />
  );
}
