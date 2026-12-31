'use client';
import { catalogPath } from '@/lib/i18n/locale';

import { EmptyPicks, useSearchPrompts } from './search-prompts';

import { ProductGridSkeleton } from '@/components/ui/skeleton';

import { completedSearch, submittedSearch } from '@/lib/products/search-tracking';
import { useEffect, useRef, useMemo, useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { useSession } from 'next-auth/react';
import { Filter, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import ProductCard from '@/components/products/product-card';
import { PaginationControls } from '@/components/ui/pagination-controls';
import { useCartStore } from '@/store/cart-store';
import { useWishlistStore } from '@/store/wishlist-store';
import { useAuthModal } from '@/hooks/use-auth-modal';
import { createTranslator, type TranslationDictionary } from '@/lib/i18n/dictionary';
import type { HomepageProduct } from '@/types/product';
import type { CategorySummary } from '@/types/category';
import type { ProductListPagination, ProductListQuery } from '@/lib/server/products';
import { buildProductQueryString } from '@/lib/products/query';
import { addToCart } from '@/lib/cart/sync';

interface ProductsPageClientProps {
  status: 'ready' | 'invalid-category' | 'error';
  initialProducts: HomepageProduct[];
  initialPagination: ProductListPagination;
  categories: CategorySummary[];
  initialQuery: ProductListQuery;
  translations: TranslationDictionary;
}

const DEFAULT_LIMIT = 10;

export function ProductsPageClient({
  initialProducts, status,
  initialPagination,
  categories,
  initialQuery,
  translations,
}: ProductsPageClientProps) {
  const { t: fallback, preferences, locale } = useStaticTranslations('common');
  const unit = preferences?.confirmed ? ` (${preferences.currency})` : '';
  const t = useMemo(() => createTranslator(translations), [translations]);
  const router = useRouter();
  const pathname = catalogPath(locale, 'products');
  const searchParams = useSearchParams();
  // Category pages carry the filter in the path rather than the query string.
  const params = new URLSearchParams(searchParams?.toString());
  if (initialQuery.category && initialQuery.category !== 'all') params.set('category', initialQuery.category);
  const currentSearch = params.toString();
  const [isPending, startTransition] = useTransition();
  const { data: session } = useSession();
  const wishlistStore = useWishlistStore();
  const { openModal } = useAuthModal();
  const { openCart } = useCartStore();

  const [keyword, setKeyword] = useState(initialQuery.search ?? '');
  const prompts = useSearchPrompts(keyword, t('searchPlaceholder') || 'Search products...');
  const [activeCategory, setActiveCategory] = useState(initialQuery.category ?? 'all');
  const [sort, setSort] = useState(
    initialQuery.sortBy && initialQuery.sortOrder
      ? `${initialQuery.sortBy}-${initialQuery.sortOrder}`
      : 'default',
  );
  const [currentPage, setCurrentPage] = useState(initialQuery.page ?? 1);
  const [wishlistLoadingId, setWishlistLoadingId] = useState<string | null>(null);
  const [cartLoadingId, setCartLoadingId] = useState<string | null>(null);

  useEffect(() => {
    setKeyword(initialQuery.search ?? '');
    setActiveCategory(initialQuery.category ?? 'all');
    setSort(
      initialQuery.sortBy && initialQuery.sortOrder
        ? `${initialQuery.sortBy}-${initialQuery.sortOrder}`
        : 'default',
    );
    setCurrentPage(initialQuery.page ?? 1);
  }, [initialQuery.search, initialQuery.category, initialQuery.sortBy, initialQuery.sortOrder, initialQuery.page]);

  const navigateWithQuery = (overrides: Partial<ProductListQuery>) => {
    startTransition(() => {
      router.push(
        buildProductQueryString({
          pathname,
          currentSearch,
          overrides,
        }),
      );
    });
  };

  const resultClick = useRef<ReturnType<typeof completedSearch>>(undefined);
  useEffect(() => {
    resultClick.current = undefined;
    const capture = () => {
      const click = completedSearch(initialQuery, status === 'ready', initialPagination.total, initialProducts.map(p => p.id));
      if (click) resultClick.current = click;
    };
    capture();
    window.addEventListener('search-submitted', capture);
    return () => window.removeEventListener('search-submitted', capture);
  }, [initialQuery, status, initialPagination, initialProducts]);

  const handleSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCurrentPage(1);
    const fields = new FormData(event.currentTarget);
    const price = (key: string) => fields.get(key) === '' ? null : Number(fields.get(key));
    const search = String(fields.get('search') ?? '').trim();
    const overrides = { search, minPrice: price('minPrice'), maxPrice: price('maxPrice'), inStock: fields.has('inStock'), page: 1 };
    const href = buildProductQueryString({ pathname, currentSearch, overrides });
    submittedSearch(search, href);
    startTransition(() => router.push(href));
  };

  const handleCategoryChange = (category: string) => {
    setActiveCategory(category);
    setCurrentPage(1);
    navigateWithQuery({
      category,
      page: 1,
    });
  };

  const handleSortChange = (value: string) => {
    setSort(value);
    const [sortBy, sortOrder] = value.split('-');
    if (value === 'default') {
      navigateWithQuery({ sortBy: 'createdAt', sortOrder: 'desc', page: 1 });
      return;
    }
    navigateWithQuery({ sortBy: sortBy as ProductListQuery['sortBy'], sortOrder: sortOrder as ProductListQuery['sortOrder'], page: 1 });
  };

  const handleResetFilters = () => {
    setKeyword('');
    setActiveCategory('all');
    setSort('default');
    setCurrentPage(1);
    startTransition(() => router.push(pathname));
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    navigateWithQuery({ page });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAddToCart = async (product: { id: string; name: string; price: number; currency: string; image?: string }) => {
    if (cartLoadingId) return;

    setCartLoadingId(product.id);
    try {
      await addToCart(product.id);
      toast.success(t('toast.addSuccess'));
      openCart();
    } catch (error) {
      console.error('Add to cart failed:', error);
      toast.error(t('toast.networkError'));
    } finally {
      setCartLoadingId(null);
    }
  };

  const handleToggleWishlist = async (productId: string) => {
    if (!session?.user) {
      openModal('login');
      toast.info(t('toast.wishlistLogin'));
      return;
    }

    const existingItem = wishlistStore.items.find((item) => item.productId === productId);

    try {
      setWishlistLoadingId(productId);
      if (existingItem) {
        const response = await fetch(`/api/wishlist/${existingItem.id}`, {
          method: 'DELETE',
        });
        const data = await response.json();
        if (response.ok && data.success) {
          wishlistStore.removeItem(existingItem.id);
          toast.success(t('toast.wishlistRemoved'));
        } else {
          toast.error(data.error || t('toast.wishlistFailed'));
        }
      } else {
        const response = await fetch('/api/wishlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId }),
        });
        const data = await response.json();
        if (response.ok && data.success) {
          const product = initialProducts.find((p) => p.id === productId);
          const wishlistItem = data.data;
          if (product) {
            wishlistStore.addItem({
              id: wishlistItem?.id,
              productId: product.id,
              name: product.name,
              price: product.price,
              image:
                product.images?.[0]?.url ||
                (product as any).image ||
                wishlistItem?.product?.images?.[0]?.url ||
                'https://next-static-oss.oss-cn-shanghai.aliyuncs.com/placeholder.png',
              addedAt: wishlistItem?.createdAt ? new Date(wishlistItem.createdAt) : undefined,
            });
          }
          toast.success(t('toast.wishlistAdded'));
        } else {
          toast.error(t('toast.wishlistFailed'));
        }
      }
    } catch (error) {
      console.error('Wishlist operation failed:', error);
      toast.error(t('toast.operationFailed'));
    } finally {
      setWishlistLoadingId(null);
    }
  };

  const categoryTab = categories.find(category => category.id === activeCategory)?.slug ?? activeCategory;
  const effectiveLimit = initialPagination.limit ?? initialQuery.limit ?? DEFAULT_LIMIT;
  const effectiveTotalPages = Math.max(1, Math.ceil((initialPagination.total ?? 0) / effectiveLimit));

  return (
    <Tabs value={categoryTab} onValueChange={handleCategoryChange} className="container mx-auto px-4 py-8" aria-busy={isPending}>
      <div className="mb-6">
        <h1 className="mb-2 text-3xl font-bold text-gray-900">{categories.find(c=>c.id===initialQuery.category || c.slug===initialQuery.category)?.name ?? t('productList')}</h1>
        <p className="text-gray-600">{t('discoverProducts')}</p>
      </div>

      <Card className="mb-6 shadow-sm">
        <CardContent className="space-y-4 py-6">
          <form key={searchParams?.toString()} onSubmit={handleSearchSubmit} className="flex flex-wrap items-end gap-3">
            <div className="w-full md:max-w-md">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  name="search"
                  aria-label={t('searchPlaceholder')}
                  clearLabel={t('clearInput')}
                  clearable
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  onClear={() => {
                    setKeyword('');
                    navigateWithQuery({ search: '', page: 1 });
                  }}
                  {...prompts.input}
                  className="pl-9 pr-10"
                />
                {prompts.list}
              </div>
            </div>

            <label className="text-sm">{t('minPrice')}{unit}<Input name="minPrice" className="w-28" type="number" min="0" max="99999999.99" step="0.01" defaultValue={initialQuery.minPrice ?? ''} /></label>
            <label className="text-sm">{t('maxPrice')}{unit}<Input name="maxPrice" className="w-28" type="number" min="0" max="99999999.99" step="0.01" defaultValue={initialQuery.maxPrice ?? ''} /></label>
            <label className="flex min-h-10 items-center gap-2 text-sm"><input name="inStock" type="checkbox" defaultChecked={initialQuery.inStock} />{t('inStockOnly')}</label>
            <Button type="submit" disabled={isPending}>{t('applyFilters')}</Button>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">{t('sort') || 'Sort by'}:</span>
              <Select value={sort} onValueChange={handleSortChange}>
                <SelectTrigger aria-label={t('sort')} className="w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sales-desc">{t('salesSort')}</SelectItem>
                  <SelectItem value="relevance-desc">{t('relevanceSort')}</SelectItem>
                  <SelectItem value="default">{t('defaultSort') || 'Default'}</SelectItem>
                  <SelectItem value="price-asc">{t('priceLowToHigh') || 'Price: Low to High'}</SelectItem>
                  <SelectItem value="price-desc">{t('priceHighToLow') || 'Price: High to Low'}</SelectItem>
                  <SelectItem value="name-asc">{t('nameAscending')}</SelectItem>
                  <SelectItem value="name-desc">{t('nameDescending')}</SelectItem>
                  <SelectItem value="createdAt-asc">{t('oldest')}</SelectItem>
                  <SelectItem value="createdAt-desc">{t('newest') || 'Newest'}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </form>

          <Separator />

          <div className="flex flex-wrap items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <TabsList aria-label={t('allCategories') || 'All'} className="min-w-0 max-w-[calc(100%-1.5rem)]">
              <TabsTrigger value="all">{t('allCategories') || 'All'}</TabsTrigger>
              {categories.map(category => (
                <TabsTrigger key={category.id} value={category.slug}>{category.name}</TabsTrigger>
              ))}
            </TabsList>
            {(keyword || activeCategory !== 'all' || sort !== 'default' || initialQuery.inStock || initialQuery.minPrice != null || initialQuery.maxPrice != null) && (
              <Button variant="ghost" size="sm" onClick={handleResetFilters} disabled={isPending}>
                {t('resetFilters') || fallback('clearFilters')}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {status === 'ready' && initialPagination && (
        <div className="mb-4 flex items-center justify-between gap-3 text-sm text-muted-foreground">
          {t('totalProducts', { count: initialPagination.total })}
          {isPending && <span role="status">{t('loading') || 'Loading...'}</span>}
        </div>
      )}

      <TabsContent value={categoryTab} aria-busy={isPending}>
        {isPending ? (
          <ProductGridSkeleton count={effectiveLimit} />
        ) : status === 'error' ? (
          <div role="alert"><Button type="button" onClick={() => router.refresh()}>{t('retryCatalog')}</Button></div>
        ) : status === 'invalid-category' ? (
          <div role="alert">{t('invalidCategory')}</div>
        ) : initialProducts.length > 0 ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {initialProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onResultClick={() => resultClick.current?.(product.id)}
                  onAddToCart={handleAddToCart}
                  onAddToWishlist={handleToggleWishlist}
                  isWishlisted={wishlistStore.items.some((item) => item.productId === product.id)}
                  wishlistLoading={wishlistLoadingId === product.id}
                  addToCartLoading={cartLoadingId === product.id}
                />
              ))}
            </div>

            {effectiveTotalPages > 1 && (
              <div className="mt-8">
                <PaginationControls
                  hrefForPage={page => buildProductQueryString({ pathname, currentSearch, overrides: { page } })}
                  currentPage={currentPage}
                  totalPages={effectiveTotalPages}
                  onPageChange={handlePageChange}
                />
                <div className="mt-4 text-center text-sm text-muted-foreground">
                  {t('rangeText', {
                    start: (currentPage - 1) * effectiveLimit + 1,
                    end: Math.min(currentPage * effectiveLimit, initialPagination.total),
                    total: initialPagination.total,
                  })}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="py-16 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <Search className="h-8 w-8" aria-hidden="true" />
            </div>
            <h3 className="mb-2 text-lg font-semibold text-gray-900">
              {t('noProducts') || fallback('emptyResults')}
            </h3>
            <p className="text-gray-600">{t('tryDifferentFilters')}</p>
            {initialQuery.search && initialPagination.total === 0 && <EmptyPicks title={t('recommendedInstead')} />}
          </div>
        )}
      </TabsContent>
    </Tabs>
  );
}
