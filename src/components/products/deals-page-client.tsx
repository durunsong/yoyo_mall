'use client';

import { catalogPath } from '@/lib/i18n/locale';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import { Gift, ChevronRight } from 'lucide-react';
import ProductCard from '@/components/products/product-card';
import Link from 'next/link';
import { useWishlistStore } from '@/store/wishlist-store';
import { useAuthModal } from '@/hooks/use-auth-modal';
import { toast } from 'sonner';
import { addToCart } from '@/lib/cart/sync';
import {
  createTranslator,
  type TranslationDictionary,
} from '@/lib/i18n/dictionary';
import type { HomepageProduct } from '@/types/product';

interface DealsPageClientProps {
  initialProducts: HomepageProduct[];
  translations: {
    common: TranslationDictionary;
    product: TranslationDictionary;
  };
  locale: string;
}

export function DealsPageClient({
  initialProducts,
  translations,
  locale,
}: DealsPageClientProps) {
  const tCommon = useMemo(
    () => createTranslator(translations.common),
    [translations.common],
  );
  const tProduct = useMemo(
    () => createTranslator(translations.product),
    [translations.product],
  );
  const { t } = useStaticTranslations('home');
  const products = useMemo(
    () =>
      initialProducts
        .filter(p => p.originalPrice != null && p.originalPrice > p.price)
        .sort(
          (a, b) => a.price / a.originalPrice! - b.price / b.originalPrice!,
        ),
    [initialProducts],
  );

  const { data: session } = useSession();
  const { openModal } = useAuthModal();
  const wishlistStore = useWishlistStore();
  const [wishlistLoadingId, setWishlistLoadingId] = useState<string | null>(
    null,
  );
  const [cartLoadingId, setCartLoadingId] = useState<string | null>(null);

  const handleAddToCart = async (product: HomepageProduct) => {
    if (cartLoadingId) return;

    setCartLoadingId(product.id);
    try {
      await addToCart(product.id);
      toast.success(tProduct('toast.addSuccess'));
    } catch (error) {
      console.error('Add to cart failed:', error);
      toast.error(tProduct('toast.networkError'));
    } finally {
      setCartLoadingId(null);
    }
  };

  const handleToggleWishlist = async (productId: string) => {
    if (!session?.user) {
      openModal('login');
      toast.info(tProduct('toast.wishlistLogin'));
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
          toast.success(tProduct('toast.wishlistRemoved'));
        } else {
          toast.error(data.error || tProduct('toast.wishlistFailed'));
        }
      } else {
        const response = await fetch('/api/wishlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId }),
        });

        const data = await response.json();

        if (response.ok && data.success) {
          const product = products.find(p => p.id === productId);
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
          toast.success(tProduct('toast.wishlistAdded'));
        } else {
          toast.error(
            data.message || data.error || tProduct('toast.wishlistFailed'),
          );
        }
      }
    } catch (error) {
      console.error('Wishlist operation failed:', error);
      toast.error(tProduct('toast.operationFailed'));
    } finally {
      setWishlistLoadingId(null);
    }
  };

  return (
    <section className="mt-4 sm:mt-7">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold sm:text-2xl">
          {t('biggestDiscounts')}
        </h2>
        <Link
          href={catalogPath(locale, 'products')}
          className="text-primary flex items-center gap-1 py-2 text-sm font-medium hover:underline"
        >
          {tCommon('viewAll')} <ChevronRight aria-hidden className="size-4" />
        </Link>
      </div>
      {products.length ? (
        <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
          {products.map(product => (
            <ProductCard
              key={product.id}
              product={product}
              onAddToCart={() => handleAddToCart(product)}
              onAddToWishlist={() => handleToggleWishlist(product.id)}
              isWishlisted={wishlistStore.items.some(
                item => item.productId === product.id,
              )}
              wishlistLoading={wishlistLoadingId === product.id}
              addToCartLoading={cartLoadingId === product.id}
            />
          ))}
        </div>
      ) : (
        <div className="py-16 text-center">
          <Gift
            className="text-muted-foreground mx-auto mb-4 size-8"
            aria-hidden
          />
          <h3 className="mb-2 text-lg font-semibold">
            {tCommon('dealsEmptyTitle')}
          </h3>
          <p className="text-muted-foreground">
            {tCommon('dealsEmptyDescription')}
          </p>
        </div>
      )}
    </section>
  );
}
