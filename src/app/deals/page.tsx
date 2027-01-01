import { createTranslator } from '@/lib/i18n/dictionary';
import { MarketOffers } from './market-offers';
import { storefrontLocale } from '@/lib/server/storefront-locale';
import { DealsPageClient } from '@/components/products/deals-page-client';
import { getDiscountedProducts } from '@/lib/server/products';
import { getDictionaries } from '@/lib/server/translations';

export const dynamic = 'force-dynamic';

export default async function DealsPage() {
  const products = await getDiscountedProducts(20);
  const locale = await storefrontLocale();
  const dictionaries = await getDictionaries(locale, [
    'common',
    'product',
    'home',
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 pt-4 pb-12 sm:px-6 sm:pt-7 lg:px-8">
      <h1 className="mb-3 text-lg font-semibold sm:text-3xl">
        {createTranslator(dictionaries.home)('dealsTitle')}
      </h1>
      <MarketOffers locale={locale} />
      <DealsPageClient
        initialProducts={products}
        translations={{
          common: dictionaries.common,
          product: dictionaries.product,
        }}
        locale={locale}
      />
    </div>
  );
}
