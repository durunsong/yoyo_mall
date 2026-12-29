'use client';

import { reportShopping } from '@/lib/performance';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Heart, Loader2, ShoppingCart, Star } from 'lucide-react';

import { useStaticTranslations } from '@/hooks/use-i18n';
import { formatCurrency } from '@/lib/currency';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

interface ProductCardProps {
  product: {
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
  onAddToWishlist?: (productId: string) => void;
  isWishlisted?: boolean;
  wishlistLoading?: boolean;
  addToCartLoading?: boolean;
  className?: string;
}

export default function ProductCard({
  product,
  onAddToCart,
  onAddToWishlist,
  isWishlisted = false,
  wishlistLoading = false,
  addToCartLoading = false,
  className = '',
}: ProductCardProps) {
  const { t } = useStaticTranslations('common');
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
    product.originalPrice != null && product.originalPrice > product.price;

  return (
    <Card
      ref={card}
      className={`group relative min-w-0 rounded-none shadow-none transition-transform duration-200 hover:-translate-y-0.5 ${className}`}
    >
      <CardContent className="flex h-full flex-col p-0">
        <div className="relative">
          <Link
            href={`/products/${product.id}`}
            className="block"
            aria-label={product.name}
          >
            <div className="bg-muted relative aspect-square overflow-hidden rounded-2xl">
              {primaryImage && primaryImage !== brokenImage ? (
                <img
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
            onClick={() => onAddToWishlist?.(product.id)}
          >
            <Heart
              className={`size-[17px] ${isWishlisted ? 'fill-current' : ''}`}
            />
          </Button>
        </div>

        <div className="flex flex-1 flex-col gap-1.5 pt-3">
          <Link
            href={`/products/${product.id}`}
            className="text-foreground line-clamp-2 text-sm font-medium [overflow-wrap:anywhere] hover:underline sm:text-base"
          >
            {product.name}
          </Link>

          {product.rating != null && product.rating > 0 && (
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
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <span className="text-lg font-semibold tabular-nums sm:text-xl">
                {formatCurrency(product.price, product.currency)}
              </span>
              {onSale && product.originalPrice != null && (
                <div className="flex flex-wrap gap-x-2 text-xs">
                  <span className="text-muted-foreground tabular-nums line-through">
                    {formatCurrency(product.originalPrice, product.currency)}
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
            {product.requiresVariant ? (
              <Button
                asChild
                className="bg-muted text-foreground hover:bg-muted/70 h-auto min-h-10 max-w-full rounded-full px-3 text-xs whitespace-normal"
              >
                <Link href={`/products/${product.id}#options`}>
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
                onClick={() =>
                  onAddToCart?.({
                    id: product.id,
                    name: product.name,
                    price: product.price,
                    currency: product.currency,
                    image: primaryImage,
                  })
                }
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
