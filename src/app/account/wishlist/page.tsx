/**
 * 心愿单页面
 * 展示用户收藏的商品列表
 */

'use client';

import { useShoppingRemoval } from '@/components/ui/removal-selection';
import { applyWishlist } from '@/components/wishlist/wishlist-sync';
import { useWishlistStore } from '@/store/wishlist-store';
import { LoadingRegion, ProductGridSkeleton, Skeleton } from '@/components/ui/skeleton';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import {
  Card,
  CardContent,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Heart,
  ShoppingCart,
  Trash2,
  Loader2,
  ArrowLeft,
} from 'lucide-react';
import { toast } from 'sonner';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { formatCatalogPrice } from '@/lib/currency';
import { addToCart } from '@/lib/cart/sync';
import { flyToCart } from '@/lib/cart/fly-to-cart';
import Image from 'next/image';
import Link from 'next/link';

// 心愿单项类型
interface WishlistItem {
  id: string;
  createdAt: string;
  product: {
    id: string;
    name: string;
    slug: string;
    price: number;
    currency: string;
    marketStock?: boolean;
    priceUnavailable?: boolean;
    requiresVariant?: boolean;
    comparePrice: number | null;
    images: Array<{
      url: string;
      alt: string | null;
    }>;
    inventory: {
      quantity: number;
    } | null;
    category: {
      name: string;
    };
  };
}

export default function WishlistPage() {
  const { status, data } = useSession();
  const { locale, preferences } = useStaticTranslations('account');
  return <WishlistContent key={`${data?.user?.id ?? status}:${locale}:${preferences?.previous}`} />;
}

function WishlistContent() {
  const router = useRouter();
  const { status } = useSession();
  const { t, locale } = useStaticTranslations('account');
  const { t: tCart } = useStaticTranslations('cart');
  const { t: tCommon } = useStaticTranslations('common');


  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [removingIds, setRemovingIds] = useState<Set<string>>(new Set());
  const [addingIds, setAddingIds] = useState<Set<string>>(new Set());

  const selection = useShoppingRemoval(wishlistItems.map(item => item.id), {
    disabled: removingIds.size > 0,
    remove: async ids => {
      const response = await fetch('/api/wishlist', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      if (!response.ok || !(await response.json()).success) throw Error('Wishlist changed');
      const removed = new Set(ids);
      useWishlistStore.setState(state => ({ items: state.items.filter(row => !removed.has(row.id)) }));
      setWishlistItems(rows => rows.filter(row => !removed.has(row.id)));
      toast.success(tCommon('removedSelection', { count: ids.length }));
    },
  });

  // 检查登录状态
  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  // 加载心愿单
  const fetchWishlist = async (signal: AbortSignal) => {
    try {
      const response = await fetch('/api/wishlist', { signal, cache: 'no-store' });
      const data = await response.json();

      if (signal.aborted) return;
      if (response.ok && data.success && Array.isArray(data.data)) {
        applyWishlist(data.data);
        setWishlistItems(data.data);
      } else {
        toast.error(data.error || t('wishlist.toasts.loadFailed'));
      }
    } catch (error) {
      if (signal.aborted) return;
      console.error('Failed to fetch wishlist:', error);
      toast.error(t('wishlist.toasts.loadFailed'));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    if (status === 'authenticated') {
      const controller = new AbortController();
      void fetchWishlist(controller.signal);
      return () => controller.abort();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  // 移除商品
  const handleRemove = async (itemId: string) => {
    try {
      setRemovingIds((prev) => new Set(prev).add(itemId));

      const response = await fetch(`/api/wishlist/${itemId}`, {
        method: 'DELETE',
      });

      const data = await response.json();

      if (response.ok && data.success) {
        useWishlistStore.getState().removeItem(itemId);
        setWishlistItems(rows => rows.filter(row => row.id !== itemId));
        toast.success(t('wishlist.toasts.removed'));
      } else {
        toast.error(data.error || t('wishlist.toasts.removeFailed'));
      }
    } catch (error) {
      console.error('Failed to remove from wishlist:', error);
      toast.error(t('wishlist.toasts.removeFailed'));
    } finally {
      setRemovingIds((prev) => {
        const newSet = new Set(prev);
        newSet.delete(itemId);
        return newSet;
      });
    }
  };

  // 添加到购物车
  const handleAddToCart = async (item: WishlistItem) => {
    if (addingIds.has(item.id)) return;
    try {
      const inStock = item.product.marketStock ?? (item.product.inventory && item.product.inventory.quantity > 0);
      
      if (!inStock) {
        toast.error(t('wishlist.toasts.outOfStock'));
        return;
      }

      if (item.product.requiresVariant) return router.push(`/products/${item.product.id}`);
      setAddingIds((prev) => new Set(prev).add(item.id));
      await addToCart(item.product.id);
      toast.success(t('wishlist.toasts.addedToCart'));
    } catch (error) {
      console.error('Failed to add to cart:', error);
      toast.error(error instanceof Error ? error.message : t('wishlist.toasts.addFailed'));
    } finally {
      setAddingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  // 计算折扣
  const getDiscount = (price: number, comparePrice: number | null) => {
    if (!comparePrice || comparePrice <= price) return null;
    const discount = ((comparePrice - price) / comparePrice) * 100;
    return Math.round(discount);
  };

  if (status === 'loading' || loading) {
    return (
      <LoadingRegion className="container mx-auto px-4 py-8">
        <Skeleton className="mb-4 h-10 w-24" />
        <Skeleton className="mb-1 h-9 w-44" />
        <Skeleton className="mb-8 h-6 w-56" />
        <ProductGridSkeleton wishlist className="grid gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" />
      </LoadingRegion>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      {/* 页面标题 */}
      <div className="mb-8">
        <Button
          variant="ghost"
          onClick={() => router.back()}
          className="mb-4"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          {t('wishlist.backButton')}
        </Button>
        <h1 className="text-3xl font-bold text-gray-900">{t('wishlist.pageTitle')}</h1>
        <p className="text-gray-600 mt-1">
          {t('wishlist.pageSubtitle', { count: wishlistItems.length })}
        </p>
      </div>

      {selection.bar}
      {/* 心愿单列表 */}
      {wishlistItems.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Heart className="mx-auto h-16 w-16 text-gray-300" />
            <h3 className="mt-4 text-lg font-medium text-gray-900">
              {t('wishlist.emptyTitle')}
            </h3>
            <p className="mt-2 text-gray-500">
              {t('wishlist.emptyDescription')}
            </p>
            <Button className="mt-6" onClick={() => router.push('/products')}>
              {tCommon('shopNow')}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {wishlistItems.map((item) => {
            const inStock = item.product.marketStock ?? (item.product.inventory && item.product.inventory.quantity > 0);
            const discount = getDiscount(item.product.price, item.product.comparePrice);

            return (
              <Card key={item.id} className={selection.selected.has(item.id) ? 'overflow-hidden ring-2 ring-primary' : 'overflow-hidden'}>
                <div className="relative">
                  {/* 商品图片 */}
                  <Link href={`/products/${item.product.id}`}>
                    <div className="aspect-square overflow-hidden bg-gray-100">
                      {item.product.images[0] ? (
                        <Image
                          src={item.product.images[0].url}
                          alt={item.product.name}
                          width={300}
                          height={300}
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
                          className="h-full w-full object-cover transition-transform hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center">
                          <span className="text-gray-400">{tCommon('productImagePlaceholder')}</span>
                        </div>
                      )}
                    </div>
                  </Link>

                  <label className="absolute top-2 left-2 grid size-10 cursor-pointer place-items-center rounded-lg bg-background/95 shadow-sm">
                    {selection.box(item.id, item.product.name)}
                  </label>
                  {/* 移除按钮 */}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute top-2 right-2 bg-white shadow-md hover:bg-red-50"
                    aria-label={tCart('removeNamed', { name: item.product.name })}
                    onClick={() => handleRemove(item.id)}
                    disabled={selection.busy || removingIds.has(item.id)}
                  >
                    {removingIds.has(item.id) ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4 text-red-500" />
                    )}
                  </Button>

                  {/* 折扣标签 */}
                  {discount && (
                    <Badge
                      variant="destructive"
                      className="absolute bottom-2 left-2"
                    >
                      -{discount}% {t('wishlist.off')}
                    </Badge>
                  )}
                </div>

                <CardContent className="p-4">
                  {/* 商品信息 */}
                  <Link href={`/products/${item.product.id}`}>
                    <h3 className="font-medium text-gray-900 line-clamp-2 hover:text-blue-600">
                      {item.product.name}
                    </h3>
                  </Link>

                  <p className="mt-1 text-sm text-gray-500">
                    {item.product.category.name}
                  </p>

                  {/* 价格 */}
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-lg font-bold text-gray-900">
                      {item.product.priceUnavailable ? (locale === 'zh-CN' ? '当前地区暂无报价' : 'No price available for this market') : formatCatalogPrice(item.product.price, item.product.currency, locale)}
                    </span>
                    {item.product.comparePrice && (
                      <span className="text-sm text-gray-500 line-through">
                        {formatCatalogPrice(item.product.comparePrice, item.product.currency, locale)}
                      </span>
                    )}
                  </div>

                  {/* 库存状态 */}
                  <div className="mt-2">
                    {inStock ? (
                      <Badge variant="secondary" className="text-xs">
                        {tCommon('inStock')}
                      </Badge>
                    ) : (
                      <Badge variant="destructive" className="text-xs">
                        {t('wishlist.outOfStock')}
                      </Badge>
                    )}
                  </div>

                  {/* 操作按钮 */}
                  <Button
                    className="w-full mt-4"
                    onClick={event => {
                      void flyToCart(event.currentTarget, item.product.images?.[0]?.url);
                      void handleAddToCart(item);
                    }}
                    disabled={!inStock || addingIds.has(item.id)}
                  >
                    {addingIds.has(item.id) ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <ShoppingCart className="mr-2 h-4 w-4" />
                    )}
                    {addingIds.has(item.id) ? t('wishlist.addingToCart') : item.product.requiresVariant ? (locale === 'zh-CN' ? '选择规格' : 'Choose options') : t('wishlist.addToCart')}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* 继续购物 */}
      {wishlistItems.length > 0 && (
        <div className="mt-8 text-center">
          <Button variant="outline" onClick={() => router.push('/products')}>
            {tCommon('shopNow')}
          </Button>
        </div>
      )}
    </div>
  );
}
