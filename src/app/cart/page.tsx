/**
 * 购物车页面
 * 展示购物车商品列表、数量管理、价格计算、优惠券应用
 */

'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useAuthModal } from '@/hooks/use-auth-modal';
import { useSession } from 'next-auth/react';
import {
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  Tag,
  X,
  ShoppingBag,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { CartStatus, useCartLine, useCartStatus } from '@/components/cart/cart-sync';
import { useCartStore } from '@/store/cart-store';
import { toast } from 'sonner';
import { formatCurrency, cartCurrency } from '@/lib/currency';
import {
  calculateShippingAmount,
  calculateTaxAmount,
  calculateCheckoutTotals,
  SHIPPING_FREE_THRESHOLD,
} from '@/lib/pricing';

export default function CartPage() {
  const router = useRouter();
  const { openModal } = useAuthModal();
  const { data: session } = useSession();
  const { t } = useStaticTranslations('cart');
  const { t: tCommon } = useStaticTranslations('common');
  const { t: tProduct } = useStaticTranslations('product');
  
  const {
    items,
    coupon,
    applyCoupon,
    clearCoupon,
  } = useCartStore();
  const [couponInput, setCouponInput] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  
  useEffect(() => {
    if (coupon?.code) {
      setCouponInput(coupon.code);
    } else {
      setCouponInput('');
    }
  }, [coupon]);

  const currency = cartCurrency(items);
  const money = (amount: number) => currency ? formatCurrency(amount, currency) : '—';

  // 计算总价
  const subtotal = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  const shippingThreshold = SHIPPING_FREE_THRESHOLD;
  const shipping = calculateShippingAmount(subtotal);
  const tax = calculateTaxAmount(subtotal);
  const { discount, total } = calculateCheckoutTotals({
    subtotal,
    shipping,
    tax,
    discount: coupon?.discount,
  });

  // 应用优惠券
  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) {
      toast.error(t('enterCouponCode'));
      return;
    }

    if (!session?.user) {
      toast.error(tProduct('toast.loginRequired'));
      return;
    }

    setApplyingCoupon(true);
    try {
      const response = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: couponInput }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || t('invalidCoupon'));
      }

      applyCoupon({
        code: data.data.coupon.code,
        discount: data.data.discountAmount,
      });
      setCouponInput(data.data.coupon.code);
      toast.success(t('couponApplied'));
    } catch (error) {
      console.error('验证优惠券失败:', error);
      toast.error(
        error instanceof Error ? error.message : t('couponError'),
      );
    } finally {
      setApplyingCoupon(false);
    }
  };

  // 移除优惠券
  const handleRemoveCoupon = () => {
    setCouponInput('');
    clearCoupon();
    toast.success(t('couponRemoved'));
  };

  const changeLine = useCartLine();
  const syncStatus = useCartStatus();

  // 结算
  const handleCheckout = () => {
    if (useCartStore.getState().syncStatus !== 'ready') return;
    if (items.length === 0) {
      toast.error(t('empty'));
      return;
    }
    if (!session?.user) return openModal('login');
    router.push('/checkout');
  };

  if (syncStatus !== 'ready') return <CartStatus />;

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="container mx-auto px-4 py-16">
          <div className="mx-auto max-w-md text-center">
            <div className="mb-6 flex justify-center">
              <div className="rounded-full bg-gray-100 p-6">
                <ShoppingCart className="h-16 w-16 text-gray-400" />
              </div>
            </div>
            <h2 className="mb-2 text-2xl font-bold text-gray-900">
              {t('empty')}
            </h2>
            <p className="mb-6 text-gray-600">
              {t('emptyCartDesc')}
            </p>
            <Link href="/products">
              <Button size="lg" className="gap-2">
                <ShoppingBag className="h-5 w-5" />
                {t('continueShopping')}
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-4 py-8">
        {/* 标题 */}
        <div className="mb-8">
          <h1 className="mb-2 text-3xl font-bold text-gray-900">
            {t('shoppingCart')}
          </h1>
          <p className="text-gray-600">
            {t('itemsCount', { count: items.length })}
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-3">
          {/* 左侧：购物车商品列表 */}
          <div className="lg:col-span-2">
            <Card>
              <CardContent className="p-6">
                <div className="space-y-4">
                  {items.map((item) => {
                    
                    return (
                      <div key={item.id}>
                        <div className="flex gap-4">
                          {/* 商品图片 */}
                          <Link
                            href={`/products/${item.productId}`}
                            className="relative h-24 w-24 overflow-hidden rounded-lg bg-gray-100"
                          >
                            <Image
                              src={item.image || 'https://via.placeholder.com/96'}
                              alt={item.name}
                              fill
                              className="object-cover"
                            />
                          </Link>

                          {/* 商品信息 */}
                          <div className="flex flex-1 flex-col justify-between">
                            <div>
                              <Link
                                href={`/products/${item.productId}`}
                                className="font-medium text-gray-900 hover:text-blue-600"
                              >
                                {item.name}
                              </Link>
                              {item.attributes && item.attributes.length > 0 && (
                                <p className="mt-1 text-sm text-gray-600">
                                  {item.attributes.map(attr => `${attr.name}: ${attr.value}`).join(', ')}
                                </p>
                              )}
                            </div>

                            {/* 价格和数量 */}
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <Button
                                  variant="outline"
                                  size="icon"
                                  className="h-8 w-8"
                                  aria-label={t('decrease')}
                                  onClick={() =>
                                    changeLine(item.id, item.quantity - 1)
                                  }
                                  disabled={item.quantity <= 1}
                                >
                                  <Minus className="h-4 w-4" />
                                </Button>
                                <span className="w-8 text-center font-medium">
                                  {item.quantity}
                                </span>
                                <Button
                                  variant="outline"
                                  size="icon"
                                  className="h-8 w-8"
                                  aria-label={t('increase')}
                                  onClick={() =>
                                    changeLine(item.id, item.quantity + 1)
                                  }
                                >
                                  <Plus className="h-4 w-4" />
                                </Button>
                              </div>

                              <div className="flex items-center gap-4">
                                <span className="text-lg font-bold text-blue-600">
                                  {item.currency ? formatCurrency(item.price * item.quantity, item.currency) : '—'}
                                </span>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                                  aria-label={t('removeNamed', { name: item.name })}
                                  onClick={() => changeLine(item.id, 0)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          </div>
                        </div>
                        <Separator className="mt-4" />
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* 继续购物 */}
            <div className="mt-4">
              <Link href="/products">
                <Button variant="outline" className="gap-2">
                  <ArrowRight className="h-4 w-4 rotate-180" />
                  {t('continueShopping')}
                </Button>
              </Link>
            </div>
          </div>

          {/* 右侧：订单摘要 */}
          <div className="lg:col-span-1">
            <div className="sticky top-4 space-y-4">
              {/* 优惠券 */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Tag className="h-5 w-5" />
                    {t('coupon')}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {coupon ? (
                    <div className="flex items-center justify-between rounded-lg bg-green-50 p-3">
                      <div className="flex items-center gap-2">
                        <Badge variant="default" className="bg-green-600">
                          {coupon.code}
                        </Badge>
                        <span className="text-sm text-green-700">
                          -{money(coupon.discount)}
                        </span>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={handleRemoveCoupon}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Input
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                        placeholder={t('enterCouponCode')}
                        className="flex-1"
                      />
                      <Button
                        onClick={handleApplyCoupon}
                        disabled={applyingCoupon || !couponInput.trim()}
                      >
                        {t('apply')}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* 订单摘要 */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">
                    {t('orderSummary')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between text-gray-600">
                    <span>{tCommon('subtotal')}</span>
                    <span>{money(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>{tCommon('shipping')}</span>
                    <span>{shipping === 0 ? t('freeLabel') : money(shipping)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>{tCommon('tax')}</span>
                    <span>{money(tax)}</span>
                  </div>
                  {coupon && (
                    <div className="flex justify-between text-green-600">
                      <span>{t('couponDiscount')}</span>
                      <span>-{money(coupon.discount)}</span>
                    </div>
                  )}
                  <Separator />
                  <div className="flex justify-between text-lg font-bold text-gray-900">
                    <span>{tCommon('total')}</span>
                    <span>{money(total)}</span>
                  </div>
                  <Button
                    className="w-full"
                    size="lg"
                    onClick={handleCheckout}
                    disabled={!currency || items.length === 0}
                  >
                    {currency ? t('proceedToCheckout') : t('currencyMismatch')}
                    <ArrowRight className="ml-2 h-5 w-5" />
                  </Button>
                  <p className="text-center text-xs text-gray-500">
                    {t('freeShippingNote', { amount: money(shippingThreshold) })}
                  </p>
                </CardContent>
              </Card>

              {/* 安全提示 */}
              <div className="rounded-lg bg-blue-50 p-4 text-sm text-blue-800">
                🔒 {t('secureCheckout')}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
