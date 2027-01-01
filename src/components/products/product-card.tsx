'use client';
import { catalogPath } from '@/lib/i18n/locale';

import { reportShopping } from '@/lib/performance';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { StorefrontImage } from '@/components/ui/storefront-image';
import { Heart, Loader2, Plus, Star } from 'lucide-react';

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
      className={`group relative min-w-0 rounded-xl border-0 bg-transparent shadow-none motion-safe:transition-transform motion-safe:duration-200 motion-safe:hover:-translate-y-0.5 ${className}`}
    >
      <CardContent
        className={`flex h-full p-0 ${list ? 'items-center' : 'flex-col'}`}
      >
        <div className={list ? 'relative w-2/5 max-w-52 shrink-0' : 'relative'}>
          <Link
            onClick={onResultClick}
            href={href}
            className="block rounded-xl"
            aria-label={product.name}
          >
            <div className="bg-muted relative aspect-square overflow-hidden rounded-xl">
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
                  className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.03]"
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
                <Badge className="absolute top-2 left-2 max-w-[calc(100%-4rem)] rounded-lg bg-emerald-900 px-2 py-1 text-[11px] [overflow-wrap:anywhere] text-white">
                  {t('featured')}
                </Badge>
              )}
              {onSale && product.originalPrice != null && (
                <Badge
                  variant="outline"
                  className="absolute top-2 left-2 rounded-lg bg-orange-50 px-2 py-1 text-[11px] text-red-700"
                >
                  <span className="sr-only">{t('specialOffer')}</span>-
                  {Math.round(
                    (1 - product.price / product.originalPrice) * 100,
                  )}
                  %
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
            className={`absolute top-1.5 right-1.5 size-9 rounded-full bg-white/95 shadow-sm hover:bg-white hover:text-rose-600 motion-safe:active:scale-90 ${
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

        <div
          className={`flex min-w-0 flex-1 flex-col gap-1 ${list ? 'p-3 sm:p-4' : 'pt-2.5'}`}
        >
          <Link
            onClick={onResultClick}
            href={href}
            className="text-foreground line-clamp-2 text-sm font-semibold [overflow-wrap:anywhere] hover:underline sm:text-[15px]"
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
          <div className="mt-auto flex flex-wrap items-center justify-between gap-1">
            {showPrice && (
              <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 [overflow-wrap:anywhere]">
                <span className="text-base font-bold tabular-nums sm:text-lg">
                  {formatCatalogPrice(product.price, product.currency, locale)}
                </span>
                {onSale && product.originalPrice != null && (
                  <del className="text-muted-foreground text-xs tabular-nums">
                    {formatCatalogPrice(
                      product.originalPrice,
                      product.currency,
                      locale,
                    )}
                  </del>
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
                className="size-9 shrink-0 rounded-full hover:bg-emerald-800 hover:text-white motion-safe:transition-transform motion-safe:active:scale-90 sm:size-10"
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
                  <Plus className="size-5" aria-hidden />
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
