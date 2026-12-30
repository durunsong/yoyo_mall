'use client';
import { catalogPath } from '@/lib/i18n/locale';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { ArrowRight, LayoutGrid } from 'lucide-react';
import type { homeContent } from '@/lib/server/home-content';
import { HomeFeature } from './home-feature';
import { StorefrontSpotlight } from './storefront-spotlight';
import { useSession } from 'next-auth/react';
import { toast } from 'sonner';
import { addToCart } from '@/lib/cart/sync';
import { Button } from '@/components/ui/button';
import ProductCard from '@/components/products/product-card';
import { useCartStore } from '@/store/cart-store';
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
}: HomePageClientProps) {
  const { t: tHome, locale } = useStaticTranslations('home');
  const categoryTitle = categoryOptions?.title || tHome('selectedCategories');
  const router = useRouter();
  const { openCart } = useCartStore();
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
      openCart();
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
  ) => {
    if (!items.length) return null;
    const carousel =
      options?.layout === 'carousel' || options?.layout === 'slider';
    const list = options?.layout === 'list';
    const layout = carousel
      ? 'grid-flow-col auto-cols-[min(72vw,17rem)] snap-x snap-mandatory overflow-x-auto py-2 [&>*]:snap-start'
      : list
        ? 'grid-cols-1'
        : `min-[360px]:grid-cols-2 ${gridColumns[options?.columns ?? 4]}`;
    return (
      <section key={items[0].id} className="mt-9 sm:mt-12" aria-label={heading}>
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {heading}
            </h2>
            {options?.subtitle && (
              <p className="text-muted-foreground mt-1 text-sm">
                {options.subtitle}
              </p>
            )}
          </div>
          <Link
            href={catalogPath(locale, 'products')}
            className="group flex shrink-0 items-center gap-2 py-2 text-sm font-medium text-emerald-800 hover:underline dark:text-emerald-300"
          >
            {options?.buttonText || tHome('viewAll')}
            <ArrowRight
              aria-hidden
              className="size-4 transition-transform group-hover:translate-x-1"
            />
          </Link>
        </div>
        <div
          className={`grid gap-x-3 gap-y-6 sm:gap-x-5 ${layout}`}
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
  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-4 pb-16 sm:px-6 sm:pt-6 md:pr-24 xl:pl-24">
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
                    className="flex flex-wrap items-center gap-3 border-b py-4 sm:gap-6 sm:py-5 lg:flex-nowrap"
                  >
                    <span
                      className={`max-w-full items-center gap-2 font-semibold [overflow-wrap:anywhere] lg:flex lg:max-w-56 lg:shrink-0 lg:border-r lg:pr-6 ${categoryOptions?.title ? 'flex' : 'hidden'}`}
                    >
                      {categoryOptions?.showIcon !== false && (
                        <LayoutGrid
                          aria-hidden
                          className="size-4 shrink-0 text-emerald-700"
                        />
                      )}
                      {categoryTitle}
                    </span>
                    <div
                      className={`flex w-full min-w-0 gap-2 py-1 ${categoryOptions?.displayType === 'carousel' ? 'overflow-x-auto [&>a]:shrink-0' : categoryOptions?.displayType === 'list' ? 'flex-col' : 'flex-wrap'}`}
                    >
                      {categories.map(category => (
                        <Link
                          key={category.id}
                          href={catalogPath(locale, 'categories', category)}
                          className="bg-muted/75 max-w-full min-w-[22%] flex-auto rounded-full px-1.5 py-2.5 text-center text-[13px] font-medium [overflow-wrap:anywhere] transition-colors hover:bg-emerald-900 hover:text-white sm:min-w-0 sm:flex-none sm:px-4 sm:text-sm"
                        >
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
              <div key={block.id} data-home-module={block.type}>
                {render()}
              </div>
            );
          })}
          {shelf(catalog, tHome('browse'))}
        </>
      )}
    </div>
  );
}
