import { MarketOffers } from './market-offers';
import { storefrontLocale } from '@/lib/server/storefront-locale';
import { DealsPageClient } from '@/components/products/deals-page-client';
import { getDiscountedProducts } from '@/lib/server/products';
import { getDictionaries } from '@/lib/server/translations';

export const dynamic = 'force-dynamic';

export default async function DealsPage() {
  const products = await getDiscountedProducts(20);
  const locale = await storefrontLocale();
  const dictionaries = await getDictionaries(locale, ['common', 'product']);

  return (
    <>
      <MarketOffers locale={locale} />
      <DealsPageClient
        initialProducts={products}
        translations={{
          common: dictionaries.common,
          product: dictionaries.product,
        }}
        locale={locale}
      />
    </>
  );
}
