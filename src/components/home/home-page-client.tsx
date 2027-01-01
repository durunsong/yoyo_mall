'use client';
import { catalogPath, localLink } from '@/lib/i18n/locale';

import { Fragment, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { ChevronRight, LayoutGrid } from 'lucide-react';
import type { homeContent } from '@/lib/server/home-content';
import { useRecentlyViewed } from './recently-viewed';
import { CategoryImage } from './category-image';
import { HomeFeature } from './home-feature';
import { StorefrontSpotlight } from './storefront-spotlight';
import { useSession } from 'next-auth/react';
import { toast } from 'sonner';
import { addToCart } from '@/lib/cart/sync';
import { Button } from '@/components/ui/button';
import ProductCard from '@/components/products/product-card';
import { useWishlistStore } from '@/store/wishlist-store';
import { useAuthModal } from '@/hooks/use-auth-modal';
import type { HomepageProduct } from '@/types/product';
import type { CategorySummary } from '@/types/category';
import type { HomeShelf, CategoryOptions } from '@/lib/server/storefront-home';

const gridColumns: Record<number, string> = {
  2: '',
  3: 'md:grid-cols-3',
  4: 'md:grid-cols-3 lg:grid-cols-4',
  5: 'md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5',
  6: 'md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6',
};

export interface HomePageClientProps {
  blocks: Awaited<ReturnType<typeof homeContent>>['blocks'];
  sections: HomeShelf[];
  catalog: HomepageProduct[];
  categories: CategorySummary[];
  categoryOptions?: CategoryOptions;
  autoplaySeconds?: number;
  heroes?: {
    title?: string;
    image: string;
    href?: string;
    buttonText?: string;
  }[];
  failed?: boolean;
  storefront?: boolean;
  offer?: React.ReactNode;
}

export function HomePageClient({
  blocks,
  sections,
  catalog,
  categories,
  categoryOptions,
  autoplaySeconds,
  heroes,
  failed,
  storefront = false,
  offer,
}: HomePageClientProps) {
  const { t: tHome, locale } = useStaticTranslations('home');
  const categoryTitle = categoryOptions?.title || tHome('selectedCategories');
  const router = useRouter();
  const wishlistStore = useWishlistStore();
  const { data: session } = useSession();
  const { openModal } = useAuthModal();
  const [wishlistLoadingId, setWishlistLoadingId] = useState<string | null>(
    null,
  );
  const [cartLoadingId, setCartLoadingId] = useState<string | null>(null);

  const combinedProductMap = useMemo(() => {
    const map = new Map<string, HomepageProduct>();
    for (const section of sections) {
      section.products.forEach(product => map.set(product.id, product));
    }
    catalog.forEach(product => map.set(product.id, product));
    return map;
  }, [sections, catalog]);
  const recent = useRecentlyViewed(storefront, combinedProductMap);
  const wishlisted = useMemo(
    () => new Set(wishlistStore.items.map(item => item.productId)),
    [wishlistStore.items],
  );

  const handleAddToCart = async (product: {
    id: string;
    name: string;
    price: number;
    currency: string;
    image?: string;
  }) => {
    if (cartLoadingId) return;

    setCartLoadingId(product.id);
    try {
      await addToCart(product.id);
      toast.success(tHome('toast.addSuccess'));
    } catch (error) {
      console.error('Add to cart failed:', error);
      toast.error(tHome('toast.networkError'));
    } finally {
      setCartLoadingId(null);
    }
  };

  const handleToggleWishlist = async (productId: string) => {
    if (!session?.user) {
      openModal('login');
      toast.info(tHome('toast.loginWishlist'));
      return;
    }

    const existingItem = wishlistStore.items.find(
      item => item.productId === productId,
    );

    try {
      setWishlistLoadingId(productId);

      if (existingItem) {
        const response = await fetch(`/api/wishlist/${existingItem.id}`, {
          method: 'DELETE',
        });
        const data = await response.json();

        if (response.ok && data.success) {
          wishlistStore.removeItem(existingItem.id);
          toast.success(tHome('toast.wishlistRemoved'));
        } else {
          toast.error(data.error || tHome('toast.wishlistFailed'));
        }
      } else {
        const response = await fetch('/api/wishlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId }),
        });

        const data = await response.json();

        if (response.ok && data.success) {
          const product = combinedProductMap.get(productId);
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
              addedAt: wishlistItem?.createdAt
                ? new Date(wishlistItem.createdAt)
                : undefined,
            });
          }
          toast.success(tHome('toast.wishlistAdded'));
        } else {
          toast.error(
            data.message || data.error || tHome('toast.wishlistFailed'),
          );
        }
      }
    } catch (error) {
      console.error('Wishlist operation failed:', error);
      toast.error(tHome('toast.operationFailed'));
    } finally {
      setWishlistLoadingId(null);
    }
  };

  const shelf = (
    items: HomepageProduct[],
    heading: string,
    options?: HomeShelf,
    action?: React.ReactNode,
  ) => {
    if (!items.length) return null;
    const carousel =
      options?.layout === 'carousel' || options?.layout === 'slider';
    const list = options?.layout === 'list';
    const layout = carousel
      ? 'grid-flow-col auto-cols-[min(72vw,17rem)] snap-x snap-mandatory overflow-x-auto py-2 [&>*]:snap-start'
      : list
        ? 'grid-cols-1'
        : `grid-cols-2 ${gridColumns[options?.columns ?? 4]}`;
    return (
      <section className="mt-5 sm:mt-9" aria-label={heading}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h2 className="text-lg font-semibold tracking-tight sm:text-2xl">
              {heading}
            </h2>
            {options?.subtitle && (
              <p className="text-muted-foreground mt-1 text-sm">
                {options.subtitle}
              </p>
            )}
          </div>
          {action ?? (
            <Link
              href={catalogPath(locale, 'products')}
              className="text-primary group flex max-w-[45%] items-center gap-1 py-2 text-[13px] font-semibold [overflow-wrap:anywhere] hover:underline"
            >
              {options?.buttonText || tHome('viewAll')}
              <ChevronRight
                aria-hidden
                className="size-4 transition-transform group-hover:translate-x-1"
              />
            </Link>
          )}
        </div>
        <div
          className={`grid gap-x-3 gap-y-5 sm:gap-x-5 ${layout}`}
          tabIndex={carousel ? 0 : undefined}
        >
          {items.map(product => (
            <ProductCard
              key={product.id}
              product={product}
              list={list}
              showPrice={options?.showPrice}
              showRating={options?.showRating}
              showDiscount={options?.showDiscount}
              onAddToCart={handleAddToCart}
              onAddToWishlist={handleToggleWishlist}
              isWishlisted={wishlisted.has(product.id)}
              wishlistLoading={wishlistLoadingId === product.id}
              addToCartLoading={cartLoadingId === product.id}
            />
          ))}
        </div>
      </section>
    );
  };
  const deals = catalog
    .filter(p => p.originalPrice && p.originalPrice > p.price)
    .slice(0, 4);
  const arrivals = catalog.filter(p => !deals.includes(p));
  const recentlyViewed = shelf(
    recent.items,
    tHome('recentlyViewed'),
    undefined,
    <button
      type="button"
      className="text-muted-foreground min-h-10 text-sm hover:underline"
      onClick={recent.clear}
    >
      {tHome('clearRecent')}
    </button>,
  );
  const firstShelf = blocks.find(block => block.type === 'product-section');
  return (
    <div className="mx-auto max-w-7xl px-4 pt-4 pb-12 sm:px-6 sm:pt-6 lg:px-8">
      {failed ? (
        <section className="py-16 text-center">
          <h1 role="alert" className="mb-5 text-2xl font-semibold">
            {tHome('unavailable')}
          </h1>
          <Button onClick={() => router.refresh()}>{tHome('retry')}</Button>
        </section>
      ) : (
        <>
          {blocks.map(block => {
            const render = () => {
              if (block.type === 'banner')
                return (
                  <StorefrontSpotlight
                    heroes={heroes}
                    autoplaySeconds={autoplaySeconds}
                    products={Array.from(combinedProductMap.values()).slice(
                      0,
                      5,
                    )}
                  />
                );
              if (block.type === 'category-nav')
                return (
                  <nav
                    aria-label={categoryTitle}
                    className="mx-auto mt-5 max-w-[825px]"
                  >
                    <span
                      className={`mb-3 max-w-full items-center gap-2 font-semibold [overflow-wrap:anywhere] ${categoryOptions?.title ? 'flex' : 'hidden'}`}
                    >
                      {categoryOptions?.showIcon !== false && (
                        <LayoutGrid
                          aria-hidden
                          className="text-primary size-4 shrink-0"
                        />
                      )}
                      {categoryTitle}
                    </span>
                    <div
                      className={
                        categoryOptions?.displayType === 'list'
                          ? 'flex flex-col gap-3'
                          : block.implicit ||
                              categoryOptions?.displayType === 'carousel'
                            ? 'flex snap-x [scrollbar-width:none] justify-between gap-[2.5%] overflow-x-auto py-1 [&>a]:w-[18%] [&>a]:shrink-0 [&>a]:snap-start'
                            : 'grid grid-cols-5 gap-x-2 gap-y-4 sm:grid-cols-4 lg:grid-cols-5'
                      }
                    >
                      {categories.map(category => (
                        <Link
                          key={category.id}
                          href={catalogPath(locale, 'categories', category)}
                          className={`group hover:text-primary flex min-w-0 items-center gap-1.5 text-center text-xs font-medium [overflow-wrap:anywhere] focus-visible:outline-offset-[-2px] sm:text-sm ${categoryOptions?.displayType === 'list' ? 'gap-4' : 'flex-col'}`}
                        >
                          {categoryOptions?.showIcon !== false && (
                            <CategoryImage src={category.image} small />
                          )}
                          {category.name}
                        </Link>
                      ))}
                    </div>
                  </nav>
                );
              if (block.type === 'product-section') {
                const section = sections.find(s => s.moduleId === block.id);
                return (
                  section &&
                  shelf(
                    section.products,
                    section.title || tHome('curated'),
                    section,
                  )
                );
              }
              return <HomeFeature type={block.type} config={block.config} />;
            };
            return (
              <Fragment key={block.id}>
                {block === firstShelf && recentlyViewed}
                <div data-home-module={block.type}>{render()}</div>
              </Fragment>
            );
          })}
          {!firstShelf && recentlyViewed}
          {shelf(
            deals,
            tHome('topDeals'),
            undefined,
            <Link
              className="text-primary flex items-center gap-1 py-2 text-[13px] font-semibold hover:underline"
              href={localLink(locale, '/deals')}
            >
              {tHome('moreDeals')}{' '}
              <ChevronRight aria-hidden className="size-4" />
            </Link>,
          )}
          {offer}
          {shelf(arrivals, tHome('newArrivals'))}
        </>
      )}
    </div>
  );
}
