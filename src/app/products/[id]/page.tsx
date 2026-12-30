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
}

export const dynamic = 'force-dynamic';

const readProduct = cache(async (id:string) => {
  const resource = (await headers()).get('x-storefront-resource');
  return getProductDetail(resource ? decodeURIComponent(resource) : id);
});

export async function generateMetadata({ params }: ProductDetailPageProps) {
  const { id } = await params;
  const product = await readProduct(id);
  if (!product) notFound();
  return generateProductSEO({
    ...product,
    locale: await storefrontLocale(),
    images: product.images.map(image => image.url),
    description: product.shortDesc || product.description || '',
  });
}

export default async function ProductDetailPage({
  params,
}: ProductDetailPageProps) {
  const { id } = await params;
  const product = await readProduct(id);

  if (!product) {
    notFound();
  }

  const [settings, session, copy] = await Promise.all([getSystemSettings(), auth(), campaignCopies(['detail'])]);
  const locale = await storefrontLocale();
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
    offers: product.price === null ? undefined : product.requiresVariant
      ? product.variants.map(offer)
      : offer({ sku: product.sku, price: product.price, inStock: product.inStock }),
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
