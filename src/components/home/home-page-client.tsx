'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { ArrowRight, LayoutGrid } from 'lucide-react';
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

interface HomePageClientProps {
  featured: HomepageProduct[];
  catalog: HomepageProduct[];
  categories: CategorySummary[];
  hero?: { title?: string; image?: string; href?: string };
  failed?: boolean;
}

export function HomePageClient({
  featured,
  catalog,
  categories,
  hero,
  failed,
}: HomePageClientProps) {
  const { t: tHome } = useStaticTranslations('home');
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
    featured.forEach(product => map.set(product.id, product));
    catalog.forEach(product => map.set(product.id, product));
    return map;
  }, [featured, catalog]);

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

  const shelf = (items: HomepageProduct[], heading: string) =>
    items.length > 0 && (
      <section className="mt-9 sm:mt-12" aria-label={heading}>
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {heading}
          </h2>
          <Link
            href="/products"
            className="group flex shrink-0 items-center gap-2 py-2 text-sm font-medium text-emerald-800 hover:underline dark:text-emerald-300"
          >
            {tHome('viewAll')}
            <ArrowRight
              aria-hidden
              className="size-4 transition-transform group-hover:translate-x-1"
            />
          </Link>
        </div>
        <div className="grid gap-x-3 gap-y-7 min-[360px]:grid-cols-2 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4">
          {items.map(product => (
            <ProductCard
              key={product.id}
              product={product}
              onAddToCart={handleAddToCart}
              onAddToWishlist={handleToggleWishlist}
              isWishlisted={wishlistStore.items.some(
                item => item.productId === product.id,
              )}
              wishlistLoading={wishlistLoadingId === product.id}
              addToCartLoading={cartLoadingId === product.id}
            />
          ))}
        </div>
      </section>
    );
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
          <StorefrontSpotlight
            hero={hero}
            products={Array.from(combinedProductMap.values()).slice(0, 5)}
          />
          {categories.length > 0 && (
            <nav
              aria-label={tHome('selectedCategories')}
              className="flex items-center gap-3 border-b py-4 sm:gap-6 sm:py-5"
            >
              <span className="hidden shrink-0 items-center gap-2 border-r pr-6 font-semibold lg:flex">
                <LayoutGrid aria-hidden className="size-4 text-emerald-700" />
                {tHome('selectedCategories')}
              </span>
              <div className="flex w-full min-w-0 flex-wrap gap-2 py-1">
                {categories.map(category => (
                  <Link
                    key={category.id}
                    href={`/products?category=${encodeURIComponent(category.id)}`}
                    className="bg-muted/75 max-w-full min-w-[22%] flex-auto rounded-full px-1.5 py-2.5 text-center text-[13px] font-medium [overflow-wrap:anywhere] transition-colors hover:bg-emerald-900 hover:text-white sm:min-w-0 sm:flex-none sm:px-4 sm:text-sm"
                  >
                    {category.name}
                  </Link>
                ))}
              </div>
            </nav>
          )}
          {shelf(featured, tHome('curated'))}
          {shelf(catalog, tHome('browse'))}
        </>
      )}
    </div>
  );
}
