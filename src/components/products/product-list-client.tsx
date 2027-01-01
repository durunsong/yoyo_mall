'use client';
import { catalogPath } from '@/lib/i18n/locale';

import { EmptyPicks, useSearchPrompts } from './search-prompts';

import { productGridClassName, ProductGridSkeleton } from '@/components/ui/skeleton';

import { completedSearch, submittedSearch } from '@/lib/products/search-tracking';
import { useEffect, useRef, useMemo, useOptimistic, useState, useSyncExternalStore, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { useSession } from 'next-auth/react';
import { ArrowUpDown, ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { toast } from 'sonner';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input, ListSearch } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ProductCard from '@/components/products/product-card';
import { PaginationControls } from '@/components/ui/pagination-controls';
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
const desktopQuery = '(min-width: 48rem)';

function watchDesktop(update: () => void) {
  const media = window.matchMedia?.(desktopQuery);
  media?.addEventListener('change', update);
  return () => media?.removeEventListener('change', update);
}

function CategoryTabs({ categories, t }: {
  categories: CategorySummary[];
  t: ReturnType<typeof createTranslator>;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<'fits' | 'start' | 'middle' | 'end'>('fits');

  function measure() {
    const list = strip.current;
    if (!list?.parentElement) return;
    // Compare with the full row, not the space left after inserting the arrows.
    if (list.scrollWidth <= list.parentElement.clientWidth + 1) setPosition('fits');
    else if (list.scrollLeft <= 1) setPosition('start');
    else if (list.scrollLeft + list.clientWidth >= list.scrollWidth - 1) setPosition('end');
    else setPosition('middle');
  }

  useEffect(() => {
    const list = strip.current!;
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const sizes = new ResizeObserver(measure);
    sizes.observe(list.parentElement!);
    sizes.observe(list);
    list.querySelectorAll('[role="tab"]').forEach(tab => sizes.observe(tab));
    return () => sizes.disconnect();
  }, [categories]);

  function move(direction: number) {
    const list = strip.current!;
    list.scrollBy({
      left: direction * Math.round(list.clientWidth * 0.8),
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  const fade = {
    fits: undefined,
    start: 'linear-gradient(to left, transparent, black 14px)',
    end: 'linear-gradient(to right, transparent, black 14px)',
    middle: 'linear-gradient(to right, transparent, black 14px, black calc(100% - 14px), transparent)',
  };
  const arrow = 'size-8 rounded-full border-primary/20 text-primary shadow-none hover:bg-primary/10 disabled:opacity-40 md:size-9';
  const tabClass = 'min-h-[33px] rounded-full border-0 px-[15px] text-[13px] focus-visible:ring-inset focus-visible:ring-offset-0 data-[state=inactive]:bg-[#f3f5f4] data-[state=inactive]:hover:bg-primary/10 data-[state=active]:font-semibold data-[state=active]:text-white lg:min-h-9 lg:px-[18px] lg:text-sm';
  return (
    <div className="flex min-w-0 items-center gap-2">
      <TabsList
        ref={strip}
        onScroll={measure}
        style={{ maskImage: fade[position] }}
        aria-label={t('categoryTitle')}
        className="flex min-h-0 min-w-0 flex-1 gap-2 rounded-none border-0 bg-transparent p-0 shadow-none [scrollbar-width:none] [&>span]:rounded-full [&>span]:border-0 [&>span]:bg-primary [&>span]:shadow-none [&:not([data-positioned])>[data-state=active]]:bg-primary [&:not([data-positioned])>[data-state=active]]:shadow-none"
      >
        <TabsTrigger className={tabClass} value="all">{t('allCategories')}</TabsTrigger>
        {categories.map(item => (
          <TabsTrigger className={tabClass} key={item.id} value={item.slug}>{item.name}</TabsTrigger>
        ))}
      </TabsList>
      {position !== 'fits' && (
        <div className="flex shrink-0 items-center gap-1 md:gap-2">
          <Button type="button" variant="outline" size="icon" aria-label={t('previousCategories')}
            className={arrow} disabled={position === 'start'} onClick={() => move(-1)}>
            <ChevronLeft className="size-4" aria-hidden />
          </Button>
          <Button type="button" variant="outline" size="icon" aria-label={t('moreCategories')}
            className={arrow} disabled={position === 'end'} onClick={() => move(1)}>
            <ChevronRight className="size-4" aria-hidden />
          </Button>
        </div>
      )}
    </div>
  );
}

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
  const sortOptions = [
    ['sales-desc', t('salesSort')],
    ['relevance-desc', t('relevanceSort')],
    ['default', t('defaultSort')],
    ['price-asc', t('priceLowToHigh')],
    ['price-desc', t('priceHighToLow')],
    ['name-asc', t('nameAscending')],
    ['name-desc', t('nameDescending')],
    ['createdAt-asc', t('oldest')],
    ['createdAt-desc', t('newest')],
  ] as const;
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

  const desktop = useSyncExternalStore(
    watchDesktop,
    () => window.matchMedia?.(desktopQuery).matches ?? false,
    () => false,
  );
  const FilterRoot = desktop ? Popover : Sheet;
  const FilterTrigger = desktop ? PopoverTrigger : SheetTrigger;
  const FilterContent = desktop ? PopoverContent : SheetContent;
  const FilterTitle = desktop ? 'h2' : SheetTitle;
  const [stockOnly, setStockOnly] = useState(false);
  const [prices, setPrices] = useState({ minPrice: '', maxPrice: '' });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [invalidRange, setInvalidRange] = useState(false);
  const filterTitle = useRef<HTMLHeadingElement>(null);
  const [keyword, setKeyword] = useState(initialQuery.search ?? '');
  const prompts = useSearchPrompts(keyword, t('searchPlaceholder'), () => setFiltersOpen(false));
  const [activeCategory, setActiveCategory] = useOptimistic(initialQuery.category ?? 'all');
  const sort =
    initialQuery.sortBy && initialQuery.sortOrder
      ? `${initialQuery.sortBy}-${initialQuery.sortOrder}`
      : 'default';
  const currentPage = initialQuery.page ?? 1;
  const [wishlistLoadingId, setWishlistLoadingId] = useState<string | null>(null);
  const [cartLoadingId, setCartLoadingId] = useState<string | null>(null);

  const navigateWithQuery = (overrides: Partial<ProductListQuery>) => {
    startTransition(() => {
      if (overrides.category) setActiveCategory(overrides.category);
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
    const fields = new FormData(event.currentTarget);
    const price = (key: string) => fields.get(key) === '' ? null : Number(fields.get(key));
    const search = String(fields.get('search') ?? '').trim();
    const minPrice = price('minPrice');
    const maxPrice = price('maxPrice');
    if (minPrice != null && maxPrice != null && minPrice > maxPrice) {
      setInvalidRange(true);
      return;
    }
    const overrides = { search, minPrice, maxPrice, inStock: fields.has('inStock'), page: 1 };
    const href = buildProductQueryString({ pathname, currentSearch, overrides });
    prompts.submit(search);
    submittedSearch(search, href);
    setFiltersOpen(false);
    startTransition(() => router.push(href));
  };

  const handleCategoryChange = (category: string) => {
    navigateWithQuery({
      category,
      page: 1,
    });
  };

  const handleSortChange = (value: string) => {
    const [sortBy, sortOrder] = value.split('-');
    if (value === 'default') {
      navigateWithQuery({ sortBy: 'createdAt', sortOrder: 'desc', page: 1 });
      return;
    }
    navigateWithQuery({ sortBy: sortBy as ProductListQuery['sortBy'], sortOrder: sortOrder as ProductListQuery['sortOrder'], page: 1 });
  };

  const handleResetFilters = () => {
    setFiltersOpen(false);
    startTransition(() => {
      setActiveCategory('all');
      router.push(pathname);
    });
  };

  const handlePageChange = (page: number) => {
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
                product.image ||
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

  const category = categories.find(c => c.id === activeCategory || c.slug === activeCategory);
  const categoryTab = category?.slug ?? activeCategory;
  const filtered = initialQuery.inStock || initialQuery.minPrice != null || initialQuery.maxPrice != null;
  const sorted = sort !== 'default' && sort !== 'createdAt-desc';
  const effectiveLimit = initialPagination.limit ?? initialQuery.limit ?? DEFAULT_LIMIT;
  const effectiveTotalPages = Math.max(1, Math.ceil((initialPagination.total ?? 0) / effectiveLimit));

  return (
    <Tabs value={categoryTab} onValueChange={handleCategoryChange} className="mx-auto max-w-7xl px-4 pt-3.5 pb-8 sm:px-6 lg:px-8 lg:pt-10" aria-busy={isPending}>
      <div className="mb-2.5 flex items-center gap-x-1 lg:mb-5">
        <div className="mr-auto flex min-w-0 flex-wrap items-center gap-x-2">
          <h1 className="text-xl font-bold wrap-anywhere max-[355px]:text-lg lg:text-[27px] lg:leading-10">
            {category?.name ?? t('shopAll')}
          </h1>
          {isPending ? (
            <span role="status" className="text-muted-foreground text-xs">{t('loading')}</span>
          ) : status === 'ready' && (
            <span className="text-muted-foreground text-xs" aria-live="polite">
              {t('totalProducts', { count: initialPagination.total })}
            </span>
          )}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1 md:gap-2">
          <Select value={sort} onValueChange={handleSortChange}>
            <SelectTrigger aria-label={t('sort')} className="w-auto gap-1 border-0 px-2 text-[13px] shadow-none md:gap-2 md:rounded-full md:border md:border-input md:px-4 md:text-sm [&>svg:last-child]:hidden">
              <ArrowUpDown className="size-4" aria-hidden="true" />
              {t('sortShort')}
              <span className="sr-only"><SelectValue /></span>
            </SelectTrigger>
            <SelectContent>
              {sortOptions.map(([value, label]) => (
                <SelectItem key={value} value={value}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="bg-border h-7 w-px md:hidden" aria-hidden="true" />
          <FilterRoot open={filtersOpen} onOpenChange={open => {
            if (open) {
              setKeyword(initialQuery.search ?? '');
              setStockOnly(!!initialQuery.inStock);
              setPrices({
                minPrice: String(initialQuery.minPrice ?? ''),
                maxPrice: String(initialQuery.maxPrice ?? ''),
              });
              setInvalidRange(false);
            }
            setFiltersOpen(open);
          }}>
            <FilterTrigger asChild>
              <Button variant="ghost" className="gap-1 px-2 text-[13px] data-[state=open]:bg-primary data-[state=open]:text-primary-foreground md:gap-2 md:rounded-full md:border md:border-input md:px-4 md:text-sm">
                <SlidersHorizontal className="size-4" aria-hidden="true" />
                {t('filterButton')}
                {filtered && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
              </Button>
            </FilterTrigger>
            <FilterContent
              side="bottom"
              aria-describedby={undefined}
              {...(desktop && { align: 'end' as const, sideOffset: 10, collisionPadding: 16, 'aria-label': t('filterButton') })}
              className={desktop
                ? 'w-[24rem] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto overscroll-contain rounded-2xl p-5'
                : 'mx-auto max-h-[90dvh] max-w-md overflow-y-auto rounded-t-2xl px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]'}
              onOpenAutoFocus={event => {
                event.preventDefault();
                filterTitle.current?.focus();
              }}
              onEscapeKeyDown={event => {
                if (prompts.list) event.preventDefault();
              }}
            >
              <FilterTitle ref={filterTitle} tabIndex={-1} className="mb-4 text-base font-semibold outline-none">
                {t('filterButton')}
              </FilterTitle>
              {desktop && (
                <Button variant="ghost" size="icon" className="absolute top-4 right-4 size-8 rounded-full"
                  aria-label={fallback('close')} onClick={() => setFiltersOpen(false)}>
                  <X className="size-4" aria-hidden />
                </Button>
              )}
              <form key={currentSearch} onSubmit={handleSearchSubmit} className="space-y-4">
                <ListSearch
                  name="search"
                  aria-label={t('searchPlaceholder')}
                  autoComplete="off"
                  clearLabel={t('clearInput')}
                  clearable
                  value={keyword}
                  onChange={event => setKeyword(event.target.value)}
                  {...prompts.input}
                >
                  {prompts.list}
                </ListSearch>
                <div className="grid grid-cols-2 gap-3">
                  {(['minPrice', 'maxPrice'] as const).map(field => (
                    <label key={field} className="min-w-0 text-sm">
                      {field === 'minPrice' ? t('minPrice') : t('maxPrice')}{unit}
                      <Input
                        name={field}
                        className="mt-1"
                        type="number"
                        aria-invalid={invalidRange}
                        aria-describedby={invalidRange ? 'price-error' : undefined}
                        onChange={event => {
                          setPrices({ ...prices, [field]: event.target.value });
                          setInvalidRange(false);
                        }}
                        inputMode="decimal"
                        min="0"
                        max="99999999.99"
                        step="0.01"
                        value={prices[field]}
                      />
                    </label>
                  ))}
                </div>
                {invalidRange && <p role="alert" id="price-error" className="text-sm text-destructive">{t('invalidRange')}</p>}
                <div className="flex flex-wrap gap-2" role="group" aria-label={t('priceRange')}>
                  {[50, 100, 200].map(limit => (
                    <Button
                      key={limit}
                      type="button"
                      variant="secondary"
                      size="sm"
                      aria-pressed={prices.minPrice === '' && prices.maxPrice === String(limit)}
                      className="h-8 flex-1 rounded-lg bg-muted/70 text-xs hover:bg-primary/10 aria-pressed:bg-primary/10 aria-pressed:text-primary aria-pressed:ring-1 aria-pressed:ring-primary/40"
                      onClick={() => {
                        setPrices({ minPrice: '', maxPrice: String(limit) });
                        setInvalidRange(false);
                      }}
                    >
                      ≤ {limit}
                    </Button>
                  ))}
                </div>
                <label className="flex min-h-8 cursor-pointer items-center gap-2 text-sm">
                  <input name="inStock" type="checkbox" className="accent-primary size-4" checked={stockOnly} onChange={event => setStockOnly(event.target.checked)} />
                  {t('inStockOnly')}
                </label>
                <div className="flex flex-wrap gap-3 border-t pt-4">
                  <Button type="button" variant="outline" className="flex-1 rounded-full" onClick={handleResetFilters} disabled={isPending}>
                    {t('resetFilters')}
                  </Button>
                  <Button type="submit" className="flex-1 rounded-full" disabled={isPending}>
                    {t('applyFilters')}
                  </Button>
                </div>
              </form>
            </FilterContent>
          </FilterRoot>
        </div>
      </div>
      <CategoryTabs categories={categories} t={t} />
      {(initialQuery.search || activeCategory !== 'all' || sorted || filtered) && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          {initialQuery.search && (
            <Button variant="secondary" size="sm" className="max-w-full gap-2 rounded-full bg-primary/5 text-primary"
              aria-label={t('clearInput')} onClick={() => navigateWithQuery({ search: '', page: 1 })}>
              <Search className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{initialQuery.search}</span>
              <X className="size-4 shrink-0" aria-hidden="true" />
            </Button>
          )}
          {sorted && (
            <Button variant="secondary" size="sm" className="gap-2 rounded-full bg-primary/5 text-primary"
              onClick={() => handleSortChange('default')}>
              {sortOptions.find(([value]) => value === sort)?.[1] ?? t('sort')}
              <X className="size-4" aria-hidden="true" />
            </Button>
          )}
          {filtered && (
            <Button variant="secondary" size="sm" className="h-auto min-h-9 gap-2 rounded-full bg-primary/5 py-1 text-primary whitespace-normal"
              onClick={() => navigateWithQuery({ minPrice: null, maxPrice: null, inStock: false, page: 1 })}>
              {[
                initialQuery.minPrice != null && t('minPrice') + unit + ': ' + initialQuery.minPrice,
                initialQuery.maxPrice != null && t('maxPrice') + unit + ': ' + initialQuery.maxPrice,
                initialQuery.inStock && t('inStockOnly'),
              ].filter(Boolean).join(' · ')}
              <X className="size-4 shrink-0" aria-hidden="true" />
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={handleResetFilters} disabled={isPending}>
            {t('resetFilters')}
          </Button>
        </div>
      )}

      <TabsContent value={categoryTab} aria-busy={isPending} className="mt-4 lg:mt-[22px]">
        {isPending ? (
          <ProductGridSkeleton count={effectiveLimit} />
        ) : status === 'error' ? (
          <div role="alert"><Button type="button" onClick={() => router.refresh()}>{t('retryCatalog')}</Button></div>
        ) : status === 'invalid-category' ? (
          <div role="alert">{t('invalidCategory')}</div>
        ) : initialProducts.length > 0 ? (
          <>
            <div className={productGridClassName}>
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
              <div className="mt-8 [&_nav>ul]:flex-wrap [&_nav>ul]:justify-center">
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
          <div className="py-6 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <Search className="h-8 w-8" aria-hidden="true" />
            </div>
            <h3 className="mb-2 text-lg font-semibold text-gray-900">
              {t('noProducts') || fallback('emptyResults')}
            </h3>
            <p className="text-gray-600">{t('tryDifferentFilters')}</p>
            {initialQuery.search && initialPagination.total === 0 && <EmptyPicks query={initialQuery.search} title={t('recommendedInstead')} />}
          </div>
        )}
      </TabsContent>
    </Tabs>
  );
}
