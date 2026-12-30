import { productLanguages } from '@/lib/server/public-index';
import { isCheckoutAmount } from '@/lib/payments/stripe-transition';
import { headers } from 'next/headers';
import { catalogPath } from '@/lib/i18n/locale';
import { storefrontLocale } from '@/lib/server/storefront-locale';
import { cache } from 'react';
import { generateProductSEO } from '@/components/seo/seo-metadata';
import { siteOrigin } from '@/lib/site-url';
import { notFound } from 'next/navigation';
import { ProductDetailClient } from '@/components/products/product-detail-client';
import { getProductDetail, getRelatedProducts } from '@/lib/server/products';
import { campaignCopies } from '@/lib/server/campaign';
import { getSystemSettings } from '@/lib/server/system-settings';
import { getDictionaries } from '@/lib/server/translations';
import { auth } from '@/lib/auth';

interface ProductDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export const dynamic = 'force-dynamic';

const readProduct = cache(async (id: string) => {
  const resource = (await headers()).get('x-storefront-resource');
  return getProductDetail(resource ? decodeURIComponent(resource) : id);
});

async function shareState(
  product: NonNullable<Awaited<ReturnType<typeof readProduct>>>,
  searchParams: ProductDetailPageProps['searchParams'],
) {
  const [params, locale, locales] = await Promise.all([
    searchParams,
    storefrontLocale(),
    productLanguages(product.id),
  ]);
  const noindex =
    !!product.marketKey ||
    !locales.includes(locale) ||
    Object.keys(params).some(k => !['lang', 'tab', 'variant'].includes(k));
  const validPrice = (price: number | null) =>
    price !== null && price > 0 && isCheckoutAmount(price, product.currency);
  const variants = product.variants.filter(v => validPrice(v.price));
  const price =
    noindex || !validPrice(product.price)
      ? null
      : product.requiresVariant
        ? variants.length
          ? Math.min(...variants.map(v => v.price))
          : null
        : product.price;
  return { noindex, locale, locales, price, variants };
}

export async function generateMetadata({
  params,
  searchParams,
}: ProductDetailPageProps) {
  const { id } = await params;
  const product = await readProduct(id);
  if (!product) notFound();
  return generateProductSEO({
    ...product,
    ...(await shareState(product, searchParams)),
    images: product.images.map(image => image.url),
    description: product.shortDesc || product.description || '',
  });
}

export default async function ProductDetailPage({
  params,
  searchParams,
}: ProductDetailPageProps) {
  const { id } = await params;
  const product = await readProduct(id);

  if (!product) {
    notFound();
  }

  const [settings, session, copy] = await Promise.all([
    getSystemSettings(),
    auth(),
    campaignCopies(['detail']),
  ]);
  const { locale, price, variants } = await shareState(product, searchParams);
  const translations = await getDictionaries(locale, ['product', 'common']);

  const relatedProducts =
    settings.productDetailConfig.recommendations.enabled && product.category
      ? await getRelatedProducts({
          categoryId: product.category.id,
          excludeProductId: product.id,
          limit: settings.productDetailConfig.recommendations.limit,
        })
      : [];

  const shareUrl = siteOrigin() + catalogPath(locale, 'products', product);
  const offer = (p: { sku: string; price: number; inStock: boolean }) => ({
    '@type': 'Offer',
    url: shareUrl,
    sku: p.sku,
    price: p.price,
    priceCurrency: product.currency,
    availability: `https://schema.org/${p.inStock ? 'InStock' : 'OutOfStock'}`,
  });
  const structured = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    url: shareUrl,
    sku: product.sku,
    description: product.shortDesc || product.description || undefined,
    image: product.images.map(image => new URL(image.url, siteOrigin()).href),
    offers:
      price === null
        ? undefined
        : product.requiresVariant
          ? variants.map(offer)
          : offer({ sku: product.sku, price, inStock: product.inStock }),
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structured).replace(/</g, '\\u003c'),
        }}
      />
      <ProductDetailClient
        key={`${id}:${product.marketKey}:${product.priceVersion}`}
        product={product}
        relatedProducts={relatedProducts}
        settings={settings}
        campaign={copy.get('detail')}
        translations={{
          product: translations.product,
          common: translations.common,
        }}
        shareUrl={shareUrl}
        sessionUser={session?.user ?? null}
      />
    </>
  );
}
