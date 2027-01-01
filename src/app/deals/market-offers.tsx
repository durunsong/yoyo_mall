import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { CopyCode } from './copy-code';
import { UtcTime } from '@/components/ui/utc-time';
import { OfferLink } from './offer-link';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { promotion } from '@/lib/promotion';
import { offerTexts } from '@/lib/server/offer-copy';
import { catalogPath, localLink, type Locale } from '@/lib/i18n/locale';
import {
  catalogScope,
  priceFields,
  projectRows,
} from '@/lib/server/catalog-prices';
import { cartPrices } from '@/lib/server/cart-pricing';
import { localizeCatalog } from '@/lib/server/localize-catalog';
import { storefrontOwner } from '@/lib/server/storefront-locale';
import { forSale } from '@/lib/server/product-operations';
import { eligibleCurrency } from '@/lib/server/sales-market';
import { CouponError, evaluateCoupon, heldCount } from '@/lib/coupon';
import { shoppingPreferences } from '@/lib/server/shopping-preferences';
import { createConverter } from '@/lib/server/rate-policy';
export async function MarketOffers({
  locale,
  compact = false,
}: {
  locale: Locale;
  compact?: boolean;
}) {
  let scope = await catalogScope();
  if (
    compact &&
    (!scope?.market || !eligibleCurrency(scope.market, scope.currency))
  )
    return null;
  if (!scope?.market) {
    const prefs = await shoppingPreferences();
    if (prefs.country && prefs.currency) {
      const market = await prisma.marketConfig.findUnique({
        where: { countryCode: prefs.country },
        include: { shippingZones: true },
      });
      if (market)
        scope = {
          market,
          currency: prefs.currency,
          convert: createConverter(prisma),
        };
    }
  }
  const ja = locale === 'ja-JP';
  const zh = locale === 'zh-CN';
  if (!scope?.market || !eligibleCurrency(scope.market, scope.currency))
    return (
      <p className="text-muted-foreground py-2 text-sm">
        {zh
          ? '请先确认购物市场与币种，查看适用的优惠券。'
          : ja
            ? 'お買い物の対象地域と通貨を確認すると、利用できるクーポンが表示されます。'
            : 'Confirm your shopping market and currency to see available coupons.'}
      </p>
    );
  const { market, currency } = scope;
  const now = new Date();
  const offers = await prisma.coupon.findMany({
    where: {
      marketId: market.id,
      currency,
      promotion: { not: Prisma.DbNull },
      isActive: true,
      startsAt: { lte: now },
      expiresAt: { gt: now },
    },
    ...(compact && { take: 1 }),
    include: heldCount,
    orderBy: { expiresAt: 'asc' },
  });
  if (!offers.length) return null;
  const texts = await offerTexts(prisma, offers, locale);
  const campaigns = offers.map(c => ({
    ...c,
    promotion: promotion.parse(c.promotion),
  }));
  if (compact) {
    const [campaign] = campaigns;
    return (
      <Link
        href={
          localLink(locale, '/deals') +
          '#offer-' +
          encodeURIComponent(campaign.code)
        }
        className="mt-6 flex items-center justify-between gap-3 rounded-[14px] bg-[#ffefe4] p-4 text-[#762e18] hover:underline sm:p-6"
      >
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h2 className="text-xl font-bold">{texts[0].title}</h2>
          <p className="mt-1 text-xs">
            {campaign.code} · {texts[0].tag}
          </p>
        </div>
        <ChevronRight aria-hidden className="size-5 shrink-0" />
      </Link>
    );
  }
  const owner = await storefrontOwner();
  const items = owner
    ? await prisma.cartItem.findMany({
        where: { userId: owner, product: { status: 'PUBLISHED' } },
        select: { productId: true, variantId: true, quantity: true },
      })
    : [];
  const basket = await cartPrices(
    prisma,
    items,
    market.countryCode + '.' + currency,
  );
  const rows = await prisma.product.findMany({
    where: {
      ...forSale(market.countryCode),
      id: { in: campaigns.flatMap(c => c.promotion.products) },
    },
    select: { ...priceFields, name: true, slug: true },
  });
  const available = (await projectRows(rows, scope))
    .filter(row => row.marketStock)
    .map(({ name, id, slug }) => ({ name, id, slug }));
  await localizeCatalog('product', available);
  return (
    <section className="grid gap-3 md:grid-cols-2">
      <h2 className="sr-only">
        {zh ? '市场优惠券' : ja ? '対象地域のクーポン' : 'Market coupons'}
      </h2>
      {campaigns.map((c, index) => {
        const copy = texts[index];
        const products = available.filter(p =>
          c.promotion.products.includes(p.id),
        );
        let reason = zh
          ? '结算时输入券码，提交订单时复核。'
          : ja
            ? 'レジでコードを入力してください。注文時に利用条件を再確認します。'
            : 'Enter the code at checkout. Availability is rechecked when ordering.';
        try {
          evaluateCoupon(c, {
            code: c.code,
            market,
            currency,
            subtotal: basket.subtotal ?? 0,
            originalCurrency: basket.originalCurrency,
            lines: products.length ? basket.lines : [],
            shippingAmount: 0,
          });
        } catch (e) {
          if (!(e instanceof CouponError)) throw e;
          reason =
            e.code === 'COUPON_LIMIT_REACHED'
              ? zh
                ? '名额已用完'
                : ja
                  ? '利用上限に達しました'
                  : 'Usage limit reached'
              : e.code === 'COUPON_MIN_AMOUNT'
                ? zh
                  ? '适用商品未满额'
                  : ja
                    ? '対象商品の合計額が不足しています'
                    : 'Minimum not met for eligible items'
                : e.code === 'COUPON_SCOPE' && !items.length && products.length
                  ? zh
                    ? '登录并加购指定商品后核对优惠'
                    : ja
                      ? 'ログインして対象商品をカートに追加すると割引を確認できます'
                      : 'Sign in and add eligible items to check the discount'
                  : zh
                    ? '当前购物车不适用'
                    : ja
                      ? 'このカートでは利用できません'
                      : 'Not available for this cart';
        }
        if (!products.length || basket.subtotal === null)
          reason = zh
            ? '商品暂不可用'
            : ja
              ? '現在ご利用いただけません'
              : 'Items unavailable';
        const offer =
          c.type === 'FREE_SHIPPING'
            ? zh
              ? '免运费'
              : ja
                ? '送料無料'
                : 'Free shipping'
            : c.type === 'PERCENTAGE'
              ? `${c.value}%`
              : `${c.value} ${currency}`;
        return (
          <article
            id={`offer-${c.code}`}
            key={c.id}
            className="min-w-0 scroll-mt-32 space-y-1.5 rounded-[14px] bg-[#ffefe4] p-4 text-xs [overflow-wrap:anywhere] text-[#762e18] only-of-type:col-span-full sm:p-6 sm:text-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-xl font-bold">{copy.title}</h3>
                <strong className="select-all">{c.code}</strong>
              </div>
              <CopyCode key={c.code} code={c.code} />
            </div>
            <span className="text-sm font-medium">
              {copy.tag} · {market.countryCode} · {offer}
            </span>
            <p>{copy.description}</p>
            <p>
              {zh
                ? '指定商品满'
                : ja
                  ? '対象商品の最低購入額'
                  : 'Eligible items from'}{' '}
              {String(c.minimumAmount)} {currency} ·{' '}
              {zh
                ? '每单一券'
                : ja
                  ? 'ご注文ごとに1枚まで'
                  : 'One coupon per order'}
            </p>
            <p className="text-xs text-[#854227]">
              {c.startsAt && <UtcTime value={c.startsAt.toISOString()} />} –{' '}
              {c.expiresAt && <UtcTime value={c.expiresAt.toISOString()} />} UTC
            </p>
            <p>{reason}</p>
            <ul className="divide-y divide-current/15 border-t border-current/15">
              {products.map(p => (
                <li key={p.id}>
                  <OfferLink
                    code={c.code}
                    name={p.name}
                    href={catalogPath(locale, 'products', p)}
                  />
                </li>
              ))}
            </ul>
          </article>
        );
      })}
    </section>
  );
}
