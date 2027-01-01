'use client';
import { catalogPath } from '@/lib/i18n/locale';

import { reportShopping } from '@/lib/performance';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Image from 'next/image';
import {
  Heart,
  Star,
  ShoppingCart,
  Truck,
  Shield,
  RotateCcw,
  Plus,
  Minus,
  Check,
  ChevronLeft,
  ChevronRight,
  X,
  Loader2,
} from 'lucide-react';
import { useSession } from 'next-auth/react';
import type { Session } from 'next-auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { useWishlistStore } from '@/store/wishlist-store';
import { useAuthModal } from '@/hooks/use-auth-modal';
import ProductCard from '@/components/products/product-card';
import { ProductReviews } from '@/components/products/product-reviews';
import { ShareMenu } from '@/components/common/share-menu';
import { defaultProductDetailConfig } from '@/lib/config/product-detail';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { formatCatalogPrice } from '@/lib/currency';
import { createTranslator, type TranslationDictionary } from '@/lib/i18n/dictionary';
import type { HomepageProduct, ProductDetailData } from '@/types/product';
import type { SystemSettings } from '@/lib/settings/system-settings';
import { DeliveryEstimate } from '@/components/cart/delivery-estimate';
import { addToCart } from '@/lib/cart/sync';
import { flyToCart, flyToWishlist } from '@/lib/cart/fly-to-cart';

const PLACEHOLDER_IMAGE =
  'https://next-static-oss.oss-cn-shanghai.aliyuncs.com/placeholder.png';

interface RealtimeProductSnapshot {
  variants: ProductDetailData['variants'];
  requiresVariant: boolean;
  price: number | null;
  priceUnavailable?: boolean;
  comparePrice: number | null;
  availableQuantity: number;
  inStock: boolean;
  isLowStock: boolean;
  updatedAt: string;
}

const ShareButtonIcon = ({ className }: { className?: string }) => (
  <img
    src="/icons/share.svg"
    alt="share"
    width={20}
    height={20}
    className={className}
    style={{ width: 20, height: 20, display: 'inline-block' }}
    loading="lazy"
    decoding="async"
  />
);

interface ProductDetailClientProps {
  product: ProductDetailData;
  relatedProducts: HomepageProduct[];
  campaign?: import('@/lib/i18n/campaign').Copy;
  settings: SystemSettings;
  translations: {
    product: TranslationDictionary;
    common: TranslationDictionary;
  };
  shareUrl: string;
  sessionUser: Session['user'] | null;
}

export function ProductDetailClient({
  product,
  relatedProducts,
  settings,
  translations,
  shareUrl,
  campaign,
  sessionUser,
}: ProductDetailClientProps) {
  const { t: fallback, locale } = useStaticTranslations('common');
  const tProduct = useMemo(() => createTranslator(translations.product), [translations.product]);
  const tCommon = useMemo(() => createTranslator(translations.common), [translations.common]);
  const { data: session } = useSession();
  const effectiveSessionUser = session?.user ?? sessionUser;
  const wishlistItems = useWishlistStore((state) => state.items);
  const addWishlistItem = useWishlistStore((state) => state.addItem);
  const removeWishlistItem = useWishlistStore((state) => state.removeItem);
  const { openModal } = useAuthModal();

  const requestedOption = useSearchParams()?.get('variant');
  const initialOption = product.variants.find(v => v.id === requestedOption && v.inStock);
  const [selectedImage, setSelectedImage] = useState(() => initialOption?.imageId
    ? Math.max(0, product.images.findIndex(image => image.id === initialOption.imageId)) : 0);
  const [quantity, setQuantity] = useState(1);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [prevImageIndex, setPrevImageIndex] = useState<number | null>(null);
  const [slideDirection, setSlideDirection] = useState<'left' | 'right'>('left');
  const [isAnimating, setIsAnimating] = useState(false);
  const [hoveredThumbnail, setHoveredThumbnail] = useState<number | null>(null);
  const [hoveredPreviewIndex, setHoveredPreviewIndex] = useState<number | null>(null);
  const [wishlistLoadingId, setWishlistLoadingId] = useState<string | null>(null);
  const [cartLoadingId, setCartLoadingId] = useState<string | null>(null);
  const [addingToCart, setAddingToCart] = useState(false);
  const [snapshot, setRealtimeData] = useState<(RealtimeProductSnapshot & { locale: string }) | null>(null);
  const realtimeData = snapshot?.locale === locale ? snapshot : null;
  const [realtimeError, setRealtimeError] = useState<string | null>(null);

  const thumbnailRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const thumbnailListRef = useRef<HTMLDivElement | null>(null);


  useEffect(() => {
    thumbnailRefs.current = [];
  }, [product.id]);

  useEffect(() => { reportShopping('detail', product.currency, product.id); }, [product.currency, product.id]);
  const [optionId, setOptionId] = useState(initialOption?.id ?? '');
  const [mustReselect, setMustReselect] = useState(false);
  const [showBar, setShowBar] = useState(false);
  const [brokenImage, setBrokenImage] = useState('');
  const purchase = useRef<HTMLDivElement>(null);
  const adding = useRef(false);
  const options = realtimeData?.variants ?? product.variants;
  const requiresOption = realtimeData?.requiresVariant ?? product.requiresVariant;
  const selected = options.find(option => option.id === optionId);
  useEffect(() => {
    const node = purchase.current;
    if (!node) return;
    // A jump from below the viewport to above it need not trigger an intersection change.
    const position = () => setShowBar(node.getBoundingClientRect().bottom <= 0);
    position();
    window.addEventListener('scroll', position, { passive: true });
    window.addEventListener('resize', position);
    return () => {
      window.removeEventListener('scroll', position);
      window.removeEventListener('resize', position);
    };
  }, []);
  useEffect(() => {
    let controller: AbortController | undefined;
    let timer: number | undefined;
    const refresh = async () => {
      controller?.abort();
      const { signal } = controller = new AbortController();
      try {
        const response = await fetch(`/api/products/${product.id}/realtime`, { cache: 'no-store', signal });
        if (!response.ok) throw Error('Unavailable');
        const { data } = await response.json();
        if (data.marketKey !== product.marketKey || (data.currency && data.currency !== product.currency)) throw Error('Stale market');
        if (!signal.aborted) { setRealtimeData({ ...data, locale }); setRealtimeError(null); }
      } catch {
        if (!signal.aborted) setRealtimeError('REFRESH_FAILED');
      }
    };
    const stop = () => { controller?.abort(); window.clearInterval(timer); };
    const resume = () => {
      stop();
      if (document.hidden) return;
      void refresh();
      timer = window.setInterval(refresh, 30_000);
    };
    resume();
    document.addEventListener('visibilitychange', resume);
    return () => { stop(); document.removeEventListener('visibilitychange', resume); };
  }, [product.id, product.marketKey, product.currency, locale]);
  useEffect(() => {
    if (optionId && (!selected?.inStock || (product.trackInventory && !product.allowOutOfStock && selected.availableQuantity < quantity))) {
      setOptionId(''); setQuantity(1); setMustReselect(true); setSelectedImage(0);
    }
  }, [optionId, selected, product.trackInventory, product.allowOutOfStock, quantity]);

  const imageList =
    product.images && product.images.length > 0
      ? product.images
      : [{ id: 'placeholder', url: PLACEHOLDER_IMAGE, alt: product.name, sortOrder: 0 }];

  const totalImages = imageList.length;

  useEffect(() => {
    if (totalImages === 0) return;
    if (selectedImage >= totalImages) {
      setSelectedImage(0);
      setPreviewIndex(0);
    }
  }, [selectedImage, totalImages]);

  useEffect(() => {
    const currentThumbnail = thumbnailRefs.current[selectedImage];
    if (currentThumbnail) {
      currentThumbnail.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [selectedImage]);

  useEffect(() => {
    if (!isAnimating) return;
    const timer = setTimeout(() => {
      setIsAnimating(false);
      setPrevImageIndex(null);
    }, 300);
    return () => clearTimeout(timer);
  }, [isAnimating]);

  const goToImage = useCallback(
    (index: number, direction: 'left' | 'right' = 'left', animate = true) => {
      if (totalImages === 0) return;
      const normalized = ((index % totalImages) + totalImages) % totalImages;
      if (normalized === selectedImage) return;

      if (animate) {
        setSlideDirection(direction);
        setPrevImageIndex(selectedImage);
        setIsAnimating(true);
      } else {
        setPrevImageIndex(null);
        setIsAnimating(false);
      }

      setSelectedImage(normalized);
      setPreviewIndex(normalized);
    },
    [selectedImage, totalImages],
  );

  const handlePrevImage = useCallback(() => {
    if (totalImages > 1) {
      goToImage(selectedImage - 1, 'right');
    }
  }, [goToImage, selectedImage, totalImages]);

  const handleNextImage = useCallback(() => {
    if (totalImages > 1) {
      goToImage(selectedImage + 1, 'left');
    }
  }, [goToImage, selectedImage, totalImages]);

  const scrollThumbnails = useCallback((direction: 'left' | 'right' | 'up' | 'down') => {
    const container = thumbnailListRef.current;
    if (!container) return;
    const scrollAmount = 120 * 3;
    if (direction === 'up' || direction === 'down') {
      container.scrollBy({
        top: direction === 'up' ? -scrollAmount : scrollAmount,
        behavior: 'smooth',
      });
    } else {
      container.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth',
      });
    }
  }, []);

  const handleThumbnailHover = useCallback(
    (index: number) => {
      setHoveredThumbnail(index);
      if (index === selectedImage) return;
      const direction = index > selectedImage ? 'left' : 'right';
      goToImage(index, direction);
    },
    [goToImage, selectedImage],
  );

  const handleThumbnailLeave = useCallback(() => {
    setHoveredThumbnail(null);
  }, []);

  const handleOpenPreview = useCallback(
    (index: number) => {
      goToImage(index, index > selectedImage ? 'left' : 'right', false);
      setPreviewOpen(true);
    },
    [goToImage, selectedImage],
  );

  const handlePreviewPrev = useCallback(() => {
    goToImage(previewIndex - 1, 'right');
  }, [goToImage, previewIndex]);

  const handlePreviewNext = useCallback(() => {
    goToImage(previewIndex + 1, 'left');
  }, [goToImage, previewIndex]);

  const primaryImage = imageList[selectedImage] ?? imageList[0];
  const primaryImageUrl = primaryImage?.url || PLACEHOLDER_IMAGE;
  const primaryImageAlt = primaryImage?.alt || product.name;
  const showMainNav = totalImages > 2;
  const showThumbnailNav = totalImages > 4;

  const recommendationLimit = settings.productDetailConfig.recommendations.limit;
  const recommendationsEnabled = settings.productDetailConfig.recommendations.enabled;
  const share = settings.productDetailConfig.share;
  const shareConfig = { ...share, title: campaign?.shareTitle || share.title, subtitle: campaign?.shareSubtitle || share.subtitle };
  const reviewTab = useSearchParams()?.get('tab') === 'reviews';
  const reviewsConfig = settings.productDetailConfig.reviews;
  const [infoTab, setInfoTab] = useState('description');
  const detailTab = reviewTab && reviewsConfig.enabled ? 'reviews' : infoTab;
  const fallbackAvailableQuantity = product.availableQuantity ?? product.inventory?.quantity ?? 0;
  const derivedPrice = selected?.price ?? realtimeData?.price ?? Number(product.price);
  const derivedComparePrice = selected ? selected.comparePrice : (realtimeData ?? product).comparePrice;
  const derivedAvailableQuantity = selected?.availableQuantity ?? (requiresOption ? 0 : realtimeData?.availableQuantity ?? fallbackAvailableQuantity);
  const unavailable = realtimeData?.priceUnavailable ?? product.priceUnavailable;
  const displayPrice = unavailable
    ? (locale === 'zh-CN'
        ? '当前地区暂无报价'
        : locale === 'ja-JP'
          ? 'この地域では現在価格設定がありません'
          : 'No price available for this market')
    : formatCatalogPrice(derivedPrice, product.currency, locale);
  const derivedInStock = !unavailable && !realtimeError && (requiresOption ? !!selected?.inStock : (realtimeData?.inStock ?? product.inStock));
  const derivedLowStock = selected?.isLowStock ?? (!requiresOption && (realtimeData?.isLowStock ?? product.isLowStock));
  const unlimited = product.allowOutOfStock || !product.trackInventory;
  const derivedDiscountPercent =
    derivedComparePrice && derivedComparePrice > derivedPrice
      ? Math.round(((derivedComparePrice - derivedPrice) / derivedComparePrice) * 100)
      : null;
  const clampedRating = Math.max(0, Math.min(5, product.averageRating));
  const hasReviews = product.reviewCount > 0;

  const handleAddToCart = async (event?: { currentTarget: EventTarget | null }) => {
    if (!derivedInStock || (!unlimited && quantity > derivedAvailableQuantity)) return;
    if (adding.current) return;
    adding.current = true;
    setAddingToCart(true);
    const origin =
      event?.currentTarget instanceof Element
        ? event.currentTarget
        : purchase.current;
    if (origin) void flyToCart(origin, imageList[selectedImage]?.url);
    try {
      await addToCart(product.id, quantity, selected?.id);
      toast.success(tProduct('addedToCart') || '已添加到购物车');
    } catch (error) {
      console.error('Failed to add to cart:', error);
      toast.error(tProduct('addToCartFailed') || '添加失败');
    } finally {
      adding.current = false;
      setAddingToCart(false);
    }
  };

  const handleToggleWishlist = async () => {
    if (!effectiveSessionUser) {
      openModal('login');
      toast.info(tProduct('wishlistLogin') || '请先登录后再添加到心愿单');
      return;
    }

    const existingItem = wishlistItems.find((item) => item.productId === product.id);
    try {
      setWishlistLoading(true);
      if (existingItem) {
        const response = await fetch(`/api/wishlist/${existingItem.id}`, {
          method: 'DELETE',
        });
        const data = await response.json();
        if (response.ok && data.success) {
          removeWishlistItem(existingItem.id);
          toast.success(tProduct('wishlistRemoved') || '已从心愿单移除');
        } else {
          toast.error(tProduct('wishlistFailed') || '操作失败');
        }
      } else {
        const response = await fetch('/api/wishlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId: product.id }),
        });
        const data = await response.json();
        if (response.ok && data.success) {
          const wishlistItem = data.data;
          const imageUrl =
            product.images?.[selectedImage]?.url || product.images?.[0]?.url || PLACEHOLDER_IMAGE;
          addWishlistItem({
            id: wishlistItem?.id,
            productId: product.id,
            name: product.name,
            price: derivedPrice,
            image: imageUrl,
            addedAt: wishlistItem?.createdAt ? new Date(wishlistItem.createdAt) : undefined,
          });
          toast.success(tProduct('wishlistAdded') || '已加入心愿单');
        } else {
          toast.error(tProduct('wishlistFailed') || '操作失败');
        }
      }
    } catch (error) {
      console.error('Wishlist operation failed:', error);
      toast.error(tProduct('operationFailed') || '操作失败，请稍后重试');
    } finally {
      setWishlistLoading(false);
    }
  };

  const handleRelatedAddToCart = async (item: {
    id: string;
    name: string;
    price: number;
    currency: string;
    image?: string;
  }) => {
    if (cartLoadingId) return;
    setCartLoadingId(item.id);
    try {
      await addToCart(item.id);
      toast.success(tProduct('addedToCart') || '已添加到购物车');
    } catch (error) {
      console.error('Add to cart failed:', error);
      toast.error(tProduct('addToCartFailed'));
    } finally {
      setCartLoadingId(null);
    }
  };

  const handleRelatedWishlist = async (productId: string) => {
    if (!effectiveSessionUser) {
      openModal('login');
      toast.info(tProduct('wishlistLogin') || '请先登录后再添加到心愿单');
      return;
    }

    const existingItem = wishlistItems.find((item) => item.productId === productId);
    try {
      setWishlistLoadingId(productId);
      if (existingItem) {
        const response = await fetch(`/api/wishlist/${existingItem.id}`, {
          method: 'DELETE',
        });
        const data = await response.json();
        if (response.ok && data.success) {
          removeWishlistItem(existingItem.id);
          toast.success(tProduct('wishlistRemoved') || '已从心愿单移除');
        } else {
          toast.error(tProduct('wishlistFailed'));
        }
      } else {
        const response = await fetch('/api/wishlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId }),
        });
        const data = await response.json();
        if (response.ok && data.success) {
          const wishlistItem = data.data;
          const relProduct = relatedProducts.find((item) => item.id === productId);
          const imageUrl =
            relProduct?.images?.[0]?.url ||
            (relProduct as any)?.image ||
            wishlistItem?.product?.images?.[0]?.url ||
            PLACEHOLDER_IMAGE;
          addWishlistItem({
            id: wishlistItem?.id,
            productId,
            name: relProduct?.name ?? '',
            price: Number(relProduct?.price ?? 0),
            image: imageUrl,
            addedAt: wishlistItem?.createdAt ? new Date(wishlistItem.createdAt) : undefined,
          });
          toast.success(tProduct('wishlistAdded') || '已加入心愿单');
        } else {
          toast.error(tProduct('wishlistFailed'));
        }
      }
    } catch (error) {
      console.error('心愿单操作失败:', error);
      toast.error(tProduct('operationFailed'));
    } finally {
      setWishlistLoadingId(null);
    }
  };

  const handleQuantityChange = (delta: number) => {
    if (unlimited) {
      setQuantity((prev) => Math.max(1, Math.min(100, prev + delta)));
      return;
    }
    const currentAvailable = derivedAvailableQuantity;
    const newQuantity = quantity + delta;
    if (newQuantity < 1) return;
    if (currentAvailable === 0) return;
    if (newQuantity <= Math.min(100, currentAvailable)) {
      setQuantity(newQuantity);
    }
  };

  const currentWishlistItem = wishlistItems.find((item) => item.productId === product.id);
  const isWishlisted = Boolean(currentWishlistItem);
  const recommendationsConfig = settings.productDetailConfig.recommendations;

  return (
    <div className="min-h-screen bg-gray-50">
      {showBar && <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-2 border-t bg-white p-3 pb-[max(12px,env(safe-area-inset-bottom))] shadow-lg md:hidden">
        <span className="truncate text-sm">{selected?.name ?? product.name} · {displayPrice}</span>
        {requiresOption && !selected ? <Button asChild><a href="#options">{tProduct('chooseVariant')}</a></Button> :
          <Button type="button" onClick={event => handleAddToCart(event)} disabled={!derivedInStock || addingToCart || (!unlimited && quantity > derivedAvailableQuantity)}>{tProduct('addToCart')}</Button>}
      </div>}
      <div className="container mx-auto px-4 py-8">
        <nav className="mb-6 flex items-center gap-2 text-sm text-gray-600">
          <Link href={`/${locale}`} prefetch={false} className="hover:text-gray-900">
            {tCommon('home')}
          </Link>
          <span>/</span>
          <Link href={catalogPath(locale, 'products')} className="hover:text-gray-900">
            {tCommon('products')}
          </Link>
          <span>/</span>
          <Link
            href={catalogPath(locale, 'categories', product.category)}
            className="hover:text-gray-900"
          >
            {product.category.name}
          </Link>
          <span>/</span>
          <span className="text-gray-900">{product.name}</span>
        </nav>

        <div className="lg:flex lg:gap-8">
          <div className="lg:w-1/2 lg:shrink-0">
            <div className="lg:sticky lg:top-24">
              <div className="hidden md:flex gap-4">
                {totalImages > 1 && (
                  <div className="relative flex flex-col">
                    <div
                      ref={thumbnailListRef}
                      className="flex max-h-[500px] w-[80px] flex-col gap-2 overflow-y-auto scrollbar-thin"
                      style={{
                        scrollbarWidth: 'thin',
                        scrollbarColor: '#d1d5db transparent',
                      }}
                    >
                      {imageList.map((image, index) => (
                        <button
                          key={image.id ?? `${product.id}-image-${index}`}
                          ref={(el) => {
                            thumbnailRefs.current[index] = el;
                          }}
                          type="button"
                          onClick={() => {
                            if (index === selectedImage) return;
                            const direction = index > selectedImage ? 'left' : 'right';
                            goToImage(index, direction);
                          }}
                          aria-label={tProduct('thumbnail', { index: index + 1 })}
                          aria-pressed={selectedImage === index}
                          onMouseEnter={() => handleThumbnailHover(index)}
                          onMouseLeave={handleThumbnailLeave}
                          className="relative h-[80px] w-[80px] shrink-0 overflow-hidden transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black cursor-pointer"
                          style={{
                            border:
                              selectedImage === index
                                ? '2px solid #000'
                                : hoveredThumbnail === index
                                  ? '2px solid rgba(0,0,0,0.5)'
                                  : '2px solid #e5e7eb',
                          }}
                        >
                          <Image
                            src={image.url || PLACEHOLDER_IMAGE}
                            sizes="80px"
                            alt={image.alt || `${product.name} ${index + 1}`}
                            fill
                            className="object-cover"
                          />
                          <span className="sr-only">{tProduct('previewImage') || '预览图片'}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex-1">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => handleOpenPreview(selectedImage)}
                      className="relative aspect-square w-full overflow-hidden bg-gray-100 focus:outline-none cursor-zoom-in"
                    >
                      {prevImageIndex !== null && isAnimating && (
                        <Image
                          key={`prev-${prevImageIndex}-${slideDirection}`}
                          src={imageList[prevImageIndex]?.url || PLACEHOLDER_IMAGE}
                          alt={imageList[prevImageIndex]?.alt || product.name}
                          fill
                          className={`absolute inset-0 object-cover ${
                            slideDirection === 'left'
                              ? 'animate-product-slide-out-left'
                              : 'animate-product-slide-out-right'
                          }`}
                          priority
                        />
                      )}
                      {!product.images.length || primaryImageUrl === brokenImage ? <span className="absolute inset-0 grid place-items-center text-sm text-gray-500">{tProduct('missingImage')}</span> : <Image
                        key={`main-${selectedImage}`}
                        sizes="(min-width: 1280px) 540px, (min-width: 768px) 46vw, 100vw"
                        onError={() => setBrokenImage(primaryImageUrl)}
                        src={primaryImageUrl}
                        alt={primaryImageAlt}
                        fill
                        className={`absolute inset-0 object-cover ${
                          isAnimating
                            ? slideDirection === 'left'
                              ? 'animate-product-slide-in-left'
                              : 'animate-product-slide-in-right'
                            : ''
                        }`}
                        priority
                      />}
                      <span className="sr-only">{tProduct('previewImage') || '预览图片'}</span>
                      {derivedDiscountPercent !== null && (
                        <Badge variant="destructive" className="absolute left-4 top-4 z-10">
                          -{derivedDiscountPercent}%
                        </Badge>
                      )}
                    </button>

                    {showMainNav && (
                      <>
                        <button
                          type="button"
                          onClick={handlePrevImage}
                          className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-gray-700 shadow hover:bg-white transition-all"
                          aria-label={tProduct('previousImage') || '上一张'}
                        >
                          <ChevronLeft className="h-5 w-5" />
                        </button>
                        <button
                          type="button"
                          onClick={handleNextImage}
                          className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-gray-700 shadow hover:bg-white transition-all"
                          aria-label={tProduct('nextImage') || '下一张'}
                        >
                          <ChevronRight className="h-5 w-5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="md:hidden space-y-4">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => handleOpenPreview(selectedImage)}
                    className="relative aspect-square w-full overflow-hidden bg-gray-100 focus:outline-none"
                  >
                    {prevImageIndex !== null && isAnimating && (
                      <Image
                        key={`prev-${prevImageIndex}-${slideDirection}`}
                        src={imageList[prevImageIndex]?.url || PLACEHOLDER_IMAGE}
                        alt={imageList[prevImageIndex]?.alt || product.name}
                        fill
                        className={`absolute inset-0 object-cover ${
                          slideDirection === 'left'
                            ? 'animate-product-slide-out-left'
                            : 'animate-product-slide-out-right'
                        }`}
                        priority
                      />
                    )}
                    {!product.images.length || primaryImageUrl === brokenImage ? <span className="absolute inset-0 grid place-items-center text-sm text-gray-500">{tProduct('missingImage')}</span> : <Image
                      key={`main-${selectedImage}`}
                      sizes="(min-width: 1280px) 540px, (min-width: 768px) 46vw, 100vw"
                        onError={() => setBrokenImage(primaryImageUrl)}
                        src={primaryImageUrl}
                      alt={primaryImageAlt}
                      fill
                      className={`absolute inset-0 object-cover ${
                        isAnimating
                          ? slideDirection === 'left'
                            ? 'animate-product-slide-in-left'
                            : 'animate-product-slide-in-right'
                          : ''
                      }`}
                      priority
                    />}
                    <span className="sr-only">{tProduct('previewImage') || '预览图片'}</span>
                    {derivedDiscountPercent !== null && (
                      <Badge variant="destructive" className="absolute left-4 top-4 z-10">
                        -{derivedDiscountPercent}%
                      </Badge>
                    )}
                  </button>

                  {showMainNav && (
                    <>
                      <button
                        type="button"
                        onClick={handlePrevImage}
                        className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-gray-700 shadow hover:bg-white"
                        aria-label={tProduct('previousImage') || '上一张'}
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNextImage}
                        className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-gray-700 shadow hover:bg-white"
                        aria-label={tProduct('nextImage') || '下一张'}
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    </>
                  )}
                </div>

                {totalImages > 1 && (
                  <div className="relative">
                    {showThumbnailNav && (
                      <>
                        <button
                          type="button"
                          onClick={() => scrollThumbnails('left')}
                          className="absolute left-0 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-gray-700 shadow hover:bg-white"
                          aria-label={tProduct('scrollLeft') || '向左滚动'}
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => scrollThumbnails('right')}
                        className="absolute right-0 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-gray-700 shadow hover:bg-white"
                          aria-label={tProduct('scrollRight') || '向右滚动'}
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </>
                    )}

                    <div
                      className={`flex gap-2 overflow-x-auto scrollbar-thin ${showThumbnailNav ? 'px-10' : ''}`}
                    >
                      {imageList.map((image, index) => (
                        <button
                          key={image.id ?? `${product.id}-image-${index}`}
                          type="button"
                          onClick={() => {
                            if (index === selectedImage) return;
                            const direction = index > selectedImage ? 'left' : 'right';
                            goToImage(index, direction);
                          }}
                          aria-label={tProduct('thumbnail', { index: index + 1 })}
                          aria-pressed={selectedImage === index}
                          onMouseEnter={() => handleThumbnailHover(index)}
                          onMouseLeave={handleThumbnailLeave}
                          className="relative h-20 w-20 shrink-0 overflow-hidden transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
                          style={{
                            border:
                              selectedImage === index
                                ? '3px solid #000'
                                : hoveredThumbnail === index
                                  ? '3px solid rgba(0,0,0,0.5)'
                                  : '3px solid transparent',
                          }}
                        >
                          <Image
                            src={image.url || PLACEHOLDER_IMAGE}
                            sizes="80px"
                            alt={image.alt || `${product.name} ${index + 1}`}
                            fill
                            className="object-cover"
                          />
                          <span className="sr-only">{tProduct('previewImage') || '预览图片'}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-8 lg:mt-0 lg:w-1/2 space-y-6">
            <div>
              <h1 className="mb-2 text-3xl font-bold text-gray-900">{product.name}</h1>
              <p className="text-gray-600">{product.shortDesc}</p>
              {product.tags && product.tags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {product.tags.map((tag) => (
                    <Badge
                      key={tag}
                      variant="secondary"
                      className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-600 shadow-sm"
                    >
                      #{tag}
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            {hasReviews ? (
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className={`h-5 w-5 ${
                        clampedRating >= i + 1
                          ? 'fill-yellow-400 text-yellow-400'
                          : clampedRating > i
                            ? 'fill-yellow-200 text-yellow-300'
                            : 'text-gray-300'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-sm text-gray-600">
                  {`${clampedRating.toFixed(1)} / 5（${product.reviewCount} ${tProduct('reviews') || 'reviews'}）`}
                </span>
                {clampedRating > 0 && (
                  <Badge
                    variant="secondary"
                    className="rounded-full bg-yellow-100 text-xs font-semibold text-yellow-700 shadow-sm"
                  >
                    {(tProduct('reviewHeat') || '热度')} {Math.round((clampedRating / 5) * 100)}%
                  </Badge>
                )}
              </div>
            ) : null}

            <Separator />

            <div className="space-y-2">
              <div className="flex items-baseline gap-3">
                <span className="text-4xl font-bold text-blue-600">
                  {displayPrice}
                </span>
                {derivedComparePrice && (
                  <span className="text-xl text-gray-400 line-through">
                    {formatCatalogPrice(derivedComparePrice, product.currency, locale)}
                  </span>
                )}
              </div>
              {derivedLowStock && (
                <p className="text-sm text-orange-600">
                  ⚠️ {tProduct('lowStock') || 'Only'} {derivedAvailableQuantity}{' '}
                  {tProduct('itemsLeft') || 'items left'}
                </p>
              )}
            </div>

            {requiresOption && <fieldset id="options" className="scroll-mt-24 space-y-3" disabled={addingToCart}>
              <legend className="font-medium">{tProduct('chooseVariant')}</legend>
              <div className="flex flex-wrap gap-2">
                {options.map(option => <Button key={option.id} variant={option.id === optionId ? 'default' : 'outline'}
                  type="button" className="h-auto min-h-11 max-w-full whitespace-normal" aria-pressed={option.id === optionId}
                  disabled={!option.inStock} onClick={() => {
                    reportShopping('variant', product.currency, product.id, option.id);
                    const url = new URL(window.location.href);
                    url.searchParams.set('variant', option.id);
                    window.history.replaceState(null, '', url);
                    setOptionId(option.id); setQuantity(1); setMustReselect(false);
                    setSelectedImage(Math.max(0, product.images.findIndex(image => image.id === option.imageId)));
                  }}>
                  {option.name} · {formatCatalogPrice(option.price, product.currency, locale)} {!option.inStock && tProduct('outOfStock')}
                </Button>)}
              </div>
              {selected && <p className="text-sm">{selected.sku} · {selected.attributes.map(a => `${a.name}: ${a.value}`).join(' / ')}</p>}
              {mustReselect && <p role="alert">{tProduct('optionChanged')}</p>}
            </fieldset>}
            <div className="flex items-center gap-2 rounded-md bg-white p-3 shadow-sm">
              {requiresOption && !selected && options.some(v => v.inStock) ? tProduct('chooseVariant') : derivedInStock ? (
                <>
                  <Check className="h-5 w-5 text-green-600" />
                  <span className="text-sm font-medium text-green-600">
                    {tProduct('inStock') || 'In Stock'}
                  </span>
                </>
              ) : (
                <span className="text-sm font-medium text-red-600">
                  {tProduct('outOfStock') || 'Out of Stock'}
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500">
              {realtimeData
                ? `${tProduct('realtimeUpdatedAt') || '实时库存'} · ${new Date(
                    realtimeData.updatedAt,
                  ).toLocaleTimeString(locale)}`
                : tProduct('realtimeLoading') || '正在同步库存...'}
              {realtimeError && (
                <span className="ml-2 text-red-500">
                  {tProduct('realtimeFailed') || '刷新失败'}
                </span>
              )}
            </p>

            <Separator />

            <div className="space-y-2">
              <label className="text-sm font-medium">{tProduct('quantity') || 'Quantity'}:</label>
              <div className="flex items-center gap-3">
                <div className="flex items-center rounded-md bg-white shadow-sm">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={tProduct('decrease')}
                    onClick={() => handleQuantityChange(-1)}
                    disabled={quantity <= 1}
                  >
                    <Minus className="h-4 w-4" />
                  </Button>
                  <span className="w-12 text-center font-medium">{quantity}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={tProduct('increase')}
                    onClick={() => handleQuantityChange(1)}
                    disabled={
                      quantity >= 100 || (!unlimited && quantity >= derivedAvailableQuantity)
                    }
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
                <span className="text-sm text-gray-600">
                  {product.allowOutOfStock
                    ? tProduct('preorderHint') || '可预订，下单后优先为您安排备货'
                    : `${derivedAvailableQuantity} ${tProduct('available') || 'available'}`}
                </span>
              </div>
            </div>

            <div ref={purchase} className="flex gap-3">
              <Button
                size="lg"
                className="flex-1"
                onClick={event => handleAddToCart(event)}
                disabled={!derivedInStock || addingToCart || (!unlimited && quantity > derivedAvailableQuantity)}
              >
                {addingToCart ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <ShoppingCart className="mr-2 h-5 w-5" />}
                {addingToCart ? (tProduct('addingToCart') || '正在加入...') : (tProduct('addToCart') || 'Add to Cart')}
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={event => {
                  if (!isWishlisted)
                    void flyToWishlist(
                      event.currentTarget,
                      imageList[selectedImage]?.url,
                    );
                  void handleToggleWishlist();
                }}
                disabled={wishlistLoading}
                aria-label={isWishlisted ? tProduct('removeFromWishlist') : tProduct('addToWishlist')}
                aria-pressed={isWishlisted}
                className={`transition-colors ${
                  isWishlisted ? 'ring-1 ring-red-200 bg-red-50 text-red-600' : 'shadow-sm'
                }`}
              >
                <Heart
                  className={`h-5 w-5 transition-colors ${
                    isWishlisted ? 'fill-red-500 text-red-500' : 'text-gray-600'
                  }`}
                />
              </Button>
              <ShareMenu
                shareConfig={shareConfig}
                url={selected ? `${shareUrl}?variant=${encodeURIComponent(selected.id)}` : shareUrl}
                title={product.name}
                description={product.shortDesc || ''}
                image={primaryImageUrl}
                trigger={
                  <Button
                    size="icon"
                    variant="outline"
                    className="h-11 w-11 p-0"
                    aria-label={tProduct('share') || '分享'}
                  >
                    <ShareButtonIcon className="h-5 w-5" />
                  </Button>
                }
                messages={{
                  defaultShareLabel: tProduct('share') || '分享',
                  copySuccess: tProduct('shareCopySuccess') || '链接已复制到剪贴板',
                  copyFailed: tProduct('shareCopyFailed') || '复制失败，请手动复制',
                }}
              />
            </div>

            <Card>
              <CardContent className="p-4">
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <Truck className="h-5 w-5 text-blue-600" />
                    <div>
                      <p className="font-medium">{tProduct('freeShipping') || fallback('deliveryLabel')}</p>
                      <p className="text-sm text-gray-600">
                        {tProduct('freeShippingDesc') || fallback('deliveryNote')}
                      </p>
                      {(!requiresOption || selected) && <DeliveryEstimate items={[{ productId: product.id, variantId: selected?.id, quantity }]} />}
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Shield className="h-5 w-5 text-blue-600" />
                    <div>
                      <p className="font-medium">{tProduct('securePayment') || fallback('paymentLabel')}</p>
                      <p className="text-sm text-gray-600">
                        {tProduct('securePaymentDesc') || fallback('paymentLabel')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <RotateCcw className="h-5 w-5 text-blue-600" />
                    <div>
                      <p className="font-medium">{tProduct('easyReturns') || fallback('returnsLabel')}</p>
                      <p className="text-sm text-gray-600">
                        {tProduct('easyReturnsDesc') || fallback('returnsLabel')}
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Tabs value={detailTab} onValueChange={value => {
                const url = new URL(window.location.href);
                if (value === 'reviews') {
                  url.searchParams.set('tab', value);
                } else {
                  setInfoTab(value);
                  url.searchParams.delete('tab');
                }
                window.history.replaceState(null, '', url);
              }}>
                <TabsList aria-label={product.name}>
                  <TabsTrigger value="description">
                    {tProduct('description') || 'Description'}
                  </TabsTrigger>
                  <TabsTrigger value="specifications">
                    {tProduct('specifications') || 'Specifications'}
                  </TabsTrigger>
                  {reviewsConfig.enabled && (
                    <TabsTrigger value="reviews">
                      {campaign?.reviewsTitle || tProduct('reviews') || 'Reviews'}（{product.reviewCount}）
                    </TabsTrigger>
                  )}
                </TabsList>

                <TabsContent value="description" className="mt-6">
                  <Card>
                    <CardContent className="prose max-w-none p-6">
                      <p className="text-gray-700">{product.description}</p>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="specifications" className="mt-6">
                  <Card>
                    <CardContent className="p-6">
                      <dl className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <dt className="font-medium text-gray-900">SKU</dt>
                          <dd className="mt-1 text-gray-600">{selected?.sku ?? product.sku}</dd>
                        </div>
                        <div>
                          <dt className="font-medium text-gray-900">
                            {tProduct('category') || 'Category'}
                          </dt>
                          <dd className="mt-1 text-gray-600">{product.category.name}</dd>
                        </div>
                        {!!product.materials?.length && <div><dt>{tProduct('material')}</dt><dd>{product.materials.join(', ')}</dd></div>}
                        {product.packageDimensions && <div><dt>{tProduct('dimensions')}</dt><dd>{product.packageDimensions}</dd></div>}
                      </dl>
                    </CardContent>
                  </Card>
                </TabsContent>

                {reviewsConfig.enabled && (
                  <TabsContent value="reviews" className="mt-6">
                    <div id="reviews" className="scroll-mt-24">
                      {campaign?.reviewsSubtitle && <p className="mb-3 text-muted-foreground">{campaign.reviewsSubtitle}</p>}
                      <ProductReviews productId={product.id} />
                    </div>
                  </TabsContent>
                )}
              </Tabs>
            </div>
          </div>
        </div>

        {recommendationsEnabled && relatedProducts.length > 0 && (
          <div className="mt-16">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-gray-900">
                {campaign?.recommendationsTitle || (recommendationsConfig.title !== defaultProductDetailConfig.recommendations.title && recommendationsConfig.title) || tProduct('relatedProducts') || 'Related Products'}
              </h2>
              <p className="text-gray-600">
                {campaign?.recommendationsSubtitle || (recommendationsConfig.subtitle !== defaultProductDetailConfig.recommendations.subtitle && recommendationsConfig.subtitle) ||
                  tProduct('relatedProductsDesc') ||
                  'You may also like these products'}
              </p>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {relatedProducts.map((relProduct) => (
                <ProductCard
                  key={relProduct.id}
                  product={relProduct}
                  onAddToCart={handleRelatedAddToCart}
                  onAddToWishlist={handleRelatedWishlist}
                  isWishlisted={wishlistItems.some((item) => item.productId === relProduct.id)}
                  wishlistLoading={wishlistLoadingId === relProduct.id}
                  addToCartLoading={cartLoadingId === relProduct.id}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="h-screen w-screen max-w-none overflow-hidden border-none bg-transparent p-0 shadow-none [&>button[data-radix-dialog-close]]:hidden">
          <DialogTitle className="sr-only">
            {tProduct('previewImage') || '预览图片'}
          </DialogTitle>

          <button
            type="button"
            onClick={() => setPreviewOpen(false)}
            className="absolute right-6 top-6 z-50 text-white transition-all hover:scale-110 hover:opacity-80 focus:outline-none"
            aria-label={tCommon('close') || 'Close'}
          >
            <X className="h-8 w-8" strokeWidth={2} />
          </button>

          <div className="flex h-full flex-col gap-4 p-4 sm:flex-row sm:gap-6 sm:p-6">
            <div className="flex max-h-[100px] shrink-0 flex-row gap-2 overflow-x-auto sm:max-h-full sm:w-28 sm:flex-col sm:overflow-y-auto">
              {imageList.map((image, index) => (
                <button
                  key={`preview-${image.id ?? index}`}
                  type="button"
                  onClick={() => {
                    if (index === selectedImage) return;
                    const direction = index > selectedImage ? 'left' : 'right';
                    goToImage(index, direction);
                  }}
                  onMouseEnter={() => setHoveredPreviewIndex(index)}
                  onMouseLeave={() => setHoveredPreviewIndex(null)}
                  className="relative h-20 w-20 shrink-0 overflow-hidden transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  style={{
                    border:
                      previewIndex === index
                        ? '3px solid #fff'
                        : hoveredPreviewIndex === index
                          ? '3px solid rgba(255,255,255,0.6)'
                          : '3px solid transparent',
                  }}
                >
                  <Image
                    src={image.url || PLACEHOLDER_IMAGE}
                    alt={image.alt || `${product.name} ${index + 1}`}
                    fill
                    className="object-cover"
                  />
                  <span className="sr-only">{tProduct('previewImage') || '预览图片'}</span>
                </button>
              ))}
            </div>

            <div className="relative flex-1">
              <div className="relative h-full w-full overflow-hidden bg-transparent">
                <Image
                  key={`preview-main-${previewIndex}`}
                  src={imageList[previewIndex]?.url || PLACEHOLDER_IMAGE}
                  alt={imageList[previewIndex]?.alt || product.name}
                  fill
                  className="object-contain"
                  sizes="100vw"
                  priority
                />
              </div>

              {totalImages > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePreviewPrev}
                    className="absolute left-4 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-gray-800 shadow-lg transition-all hover:bg-white hover:scale-110 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-black/50"
                    aria-label={tProduct('previousImage') || '上一张'}
                  >
                    <ChevronLeft className="h-6 w-6" />
                  </button>
                  <button
                    type="button"
                    onClick={handlePreviewNext}
                    className="absolute right-4 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-gray-800 shadow-lg transition-all hover:bg-white hover:scale-110 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-black/50"
                    aria-label={tProduct('nextImage') || '下一张'}
                  >
                    <ChevronRight className="h-6 w-6" />
                  </button>
                </>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
