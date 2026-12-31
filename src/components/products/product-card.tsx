'use client';
import { catalogPath } from '@/lib/i18n/locale';

import { reportShopping } from '@/lib/performance';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { StorefrontImage } from '@/components/ui/storefront-image';
import { Heart, Loader2, ShoppingCart, Star } from 'lucide-react';

import { useStaticTranslations } from '@/hooks/use-i18n';
import { formatCatalogPrice } from '@/lib/currency';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { flyToCart, flyToWishlist } from '@/lib/cart/fly-to-cart';

interface ProductCardProps {
  product: {
    slug?: string;
    id: string;
    name: string;
    price: number;
    currency: string;
    originalPrice?: number;
    image?: string;
    images?: Array<{ url: string }>;
    rating?: number;
    reviews?: number | Array<{ rating: number }>;
    inStock?: boolean;
    featured?: boolean;
    requiresVariant?: boolean;
  };
  onAddToCart?: (product: {
    id: string;
    name: string;
    price: number;
    currency: string;
    image?: string;
  }) => void | Promise<void>;
  onResultClick?: () => void;
  onAddToWishlist?: (productId: string) => void;
  isWishlisted?: boolean;
  wishlistLoading?: boolean;
  addToCartLoading?: boolean;
  list?: boolean;
  showPrice?: boolean;
  showDiscount?: boolean;
  showRating?: boolean;
  className?: string;
}

export default function ProductCard({
  product,
  onAddToCart,
  onResultClick,
  onAddToWishlist,
  isWishlisted = false,
  wishlistLoading = false,
  addToCartLoading = false,
  list = false,
  showPrice = true,
  showDiscount = true,
  showRating = true,
  className = '',
}: ProductCardProps) {
  const { t, locale } = useStaticTranslations('common');
  const href = catalogPath(locale, 'products', product);
  const [brokenImage, setBrokenImage] = useState<string>();
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!card.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        reportShopping('exposure', product.currency, product.id);
        observer.disconnect();
      }
    });
    observer.observe(card.current);
    return () => observer.disconnect();
  }, [product.id, product.currency]);
  const primaryImage = product.image || product.images?.[0]?.url;
  const reviewCount = Array.isArray(product.reviews)
    ? product.reviews.length
    : (product.reviews ?? 0);
  const inStock = product.inStock ?? true;
  const onSale =
    showDiscount &&
    product.originalPrice != null &&
    product.originalPrice > product.price;

  return (
    <Card
      ref={card}
      className={`group relative min-w-0 overflow-hidden rounded-2xl transition-[transform,box-shadow] duration-200 hover:shadow-md motion-safe:hover:-translate-y-0.5 ${className}`}
    >
      <CardContent
        className={`flex h-full p-0 ${list ? 'items-center' : 'flex-col'}`}
      >
        <div className={list ? 'relative w-2/5 max-w-52 shrink-0' : 'relative'}>
          <Link
            onClick={onResultClick}
            href={href}
            className="block"
            aria-label={product.name}
          >
            <div className="bg-muted relative aspect-square overflow-hidden">
              {primaryImage && primaryImage !== brokenImage ? (
                <StorefrontImage
                  src={primaryImage}
                  ref={node => {
                    // A failed SSR request may finish before React attaches onError.
                    if (node?.complete && !node.naturalWidth)
                      setBrokenImage(primaryImage);
                  }}
                  onError={() => setBrokenImage(primaryImage)}
                  alt={product.name}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  loading="lazy"
                  sizes={
                    list
                      ? '(min-width: 640px) 208px, 40vw'
                      : '(min-width: 1024px) 320px, (min-width: 360px) 48vw, 100vw'
                  }
                />
              ) : (
                <div className="text-muted-foreground flex h-full items-center justify-center text-sm">
                  {t('productImagePlaceholder')}
                </div>
              )}

              {!inStock && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/55">
                  <span className="font-semibold text-white">
                    {t('outOfStock')}
                  </span>
                </div>
              )}

              {product.featured && !onSale && (
                <Badge className="absolute top-2 left-2 rounded-full bg-emerald-900 py-1 text-white">
                  {t('featured')}
                </Badge>
              )}
              {onSale && (
                <Badge className="absolute top-2 left-2 rounded-full bg-rose-700 px-2 py-1 text-[11px] text-white">
                  {t('specialOffer')}
                </Badge>
              )}
            </div>
          </Link>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={
              isWishlisted ? t('removeFromWishlist') : t('addToWishlist')
            }
            aria-pressed={isWishlisted}
            disabled={wishlistLoading}
            className={`absolute top-2 right-2 size-9 rounded-full bg-white/95 shadow-sm hover:bg-white hover:text-rose-600 ${
              isWishlisted ? 'text-rose-600' : 'text-neutral-800'
            }`}
            onClick={event => {
              if (!isWishlisted)
                void flyToWishlist(event.currentTarget, primaryImage);
              onAddToWishlist?.(product.id);
            }}
          >
            <Heart
              className={`size-[17px] ${isWishlisted ? 'fill-current' : ''}`}
            />
          </Button>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-3 sm:p-4">
          <Link
            onClick={onResultClick}
            href={href}
            className="text-foreground line-clamp-2 text-sm font-medium [overflow-wrap:anywhere] hover:underline sm:text-base"
          >
            {product.name}
          </Link>

          {showRating && product.rating != null && product.rating > 0 && (
            <div className="text-muted-foreground flex items-center gap-1 text-xs">
              <Star
                aria-hidden
                className="size-3.5 fill-amber-500 text-amber-500"
              />
              <span aria-label={t('ratingLabel', { rating: product.rating })}>
                {product.rating.toFixed(1)}
              </span>
              <span>({reviewCount})</span>
            </div>
          )}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-1 pt-1">
            {showPrice && (
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <span className="text-lg font-semibold tabular-nums sm:text-xl">
                  {formatCatalogPrice(product.price, product.currency, locale)}
                </span>
                {onSale && product.originalPrice != null && (
                  <div className="flex flex-wrap gap-x-2 text-xs">
                    <span className="text-muted-foreground tabular-nums line-through">
                      {formatCatalogPrice(product.originalPrice, product.currency, locale)}
                    </span>
                    <span className="font-medium text-rose-600">
                      -
                      {Math.round(
                        (1 - product.price / product.originalPrice) * 100,
                      )}
                      %
                    </span>
                  </div>
                )}
              </div>
            )}
            {product.requiresVariant ? (
              <Button
                asChild
                className="bg-muted text-foreground hover:bg-muted/70 h-auto min-h-10 max-w-full rounded-full px-3 text-xs whitespace-normal"
              >
                <Link onClick={onResultClick} href={`${href}#options`}>
                  {t('chooseVariant')}
                </Link>
              </Button>
            ) : (
              <Button
                type="button"
                size="icon"
                title={t('addToCart')}
                className="shrink-0 rounded-full bg-emerald-950 text-white hover:bg-emerald-800 dark:bg-emerald-200 dark:text-emerald-950"
                disabled={!inStock || addToCartLoading}
                onClick={event => {
                  void flyToCart(event.currentTarget, primaryImage);
                  onAddToCart?.({
                    id: product.id,
                    name: product.name,
                    price: product.price,
                    currency: product.currency,
                    image: primaryImage,
                  });
                }}
              >
                {addToCartLoading ? (
                  <Loader2 className="size-[17px] animate-spin" />
                ) : (
                  <ShoppingCart className="size-[17px]" />
                )}
                <span className="sr-only">
                  {addToCartLoading ? t('addingToCart') : t('addToCart')}
                </span>
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
