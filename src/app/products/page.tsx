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
    return Array.isArray(value) ? value[0] : value ?? undefined;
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
    page: page && Number.isSafeInteger(page) && page > 0 && page <= 21474836 ? page : 1,
    limit: Number.isInteger(limit) && limit > 0 ? Math.min(100, limit) : DEFAULT_PAGE_SIZE,
    search: getParam('search')?.trim() || undefined,
    category: getParam('category') || undefined,
    minPrice: price('minPrice'), maxPrice: price('maxPrice'), inStock: getParam('inStock') === '1',
    sortBy: sort === 'sales' || sort === 'relevance' || sort === 'price' || sort === 'name' || sort === 'createdAt' ? sort : undefined,
    sortOrder: direction === 'asc' || direction === 'desc' ? direction : undefined,
  };
}

export default async function ProductsPage({ searchParams }: ProductsPageProps) {
  const resolvedSearchParams = await searchParams;
  const query = parseQuery(resolvedSearchParams);
  const category = (await headers()).get('x-storefront-resource');
  if (category) query.category = decodeURIComponent(category);

  const locale = await storefrontLocale();

  const [productList, categories, dictionaries] = await Promise.all([
    getProductList(query),
    getActiveCategories().catch(() => null),
    getDictionaries(locale, ['product']),
  ]);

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
