'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { ArrowRight } from 'lucide-react';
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
  const [brokenImage, setBrokenImage] = useState<string>();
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

  const hasProducts = featured.length > 0 || catalog.length > 0;

  const handleAddToCart = async (product: {
    id: string;
    name: string;
    price: number;
    currency: string;
    image?: string;
  }) => {
    if (cartLoadingId) return;
    if (!session?.user) {
      openModal('login');
      toast.info(tHome('toast.loginRequired'));
      return;
    }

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

  const first = featured[0] ?? catalog[0];
  const image = hero?.image ?? first?.image;
  const title = hero?.title || first?.name || tHome('browse');
  const href =
    hero?.href ?? (!hero && first ? `/products/${first.id}` : '/products');
  const shelf = (items: HomepageProduct[], heading: string) =>
    items.length > 0 && (
      <section className="py-6" aria-label={heading}>
        <h2 className="mb-4 text-2xl font-semibold tracking-tight">
          {heading}
        </h2>
        <div className="grid gap-4 min-[380px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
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
    <div className="mx-auto max-w-7xl px-4 pt-4 pb-14 sm:px-6">
      {failed ? (
        <section className="py-16 text-center">
          <h1 role="alert" className="mb-5 text-2xl font-semibold">
            {tHome('unavailable')}
          </h1>
          <Button onClick={() => router.refresh()}>{tHome('retry')}</Button>
        </section>
      ) : (
        <>
          <section className="grid items-center gap-5 rounded-2xl bg-stone-100 p-5 text-stone-950 sm:p-8 md:grid-cols-2">
            {image && brokenImage !== image ? (
              <img
                src={image}
                alt={title}
                fetchPriority="high"
                ref={node => {
                  // A failed SSR request may finish before React attaches onError.
                  if (node?.complete && !node.naturalWidth) setBrokenImage(image);
                }}
                onError={() => setBrokenImage(image)}
                className="h-48 w-full object-contain md:order-last md:h-80"
              />
            ) : image ? (
              <p
                role="img"
                aria-label={title}
                className="text-stone-600 md:order-last"
              >
                {tHome('imageUnavailable')}
              </p>
            ) : null}
            <div className="min-w-0 md:py-8">
              <h1 className="text-3xl leading-tight font-semibold tracking-tight text-balance [overflow-wrap:anywhere] md:text-5xl">
                {title}
              </h1>
              {!first && (
                <p className="mt-3 text-stone-700">{tHome('empty')}</p>
              )}
              <Button
                asChild
                size="lg"
                className="mt-5 h-auto min-h-11 max-w-full py-3 whitespace-normal focus-visible:ring-2"
              >
                <Link href={href}>
                  {tHome('explore')}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </section>
          {shelf(featured, tHome('curated'))}
          {shelf(catalog, tHome('browse'))}
          {categories.length > 0 && (
            <nav
              aria-label={tHome('selectedCategories')}
              className="flex flex-wrap gap-3 border-t pt-6"
            >
              {categories.map(category => (
                <Link
                  key={category.id}
                  href={`/products?category=${encodeURIComponent(category.id)}`}
                  className="hover:bg-muted rounded-full border px-5 py-3 text-sm focus-visible:ring-2"
                >
                  {category.name}
                </Link>
              ))}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
