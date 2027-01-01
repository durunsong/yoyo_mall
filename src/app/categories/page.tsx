import { categoryCovers } from '@/components/home/category-covers';
import { cache } from 'react';
import { localizedSEO } from '@/components/seo/seo-metadata';
import { siteLanguages } from '@/lib/server/public-index';
import { storedMarket } from '@/lib/server/shopping-preferences';
import { catalogPath } from '@/lib/i18n/locale';
import { storefrontLocale } from '@/lib/server/storefront-locale';
import Link from 'next/link';
import { CategoryImage } from '@/components/home/category-image';
import { Package } from 'lucide-react';
import { getActiveCategories } from '@/lib/server/categories';
import { getDictionaries } from '@/lib/server/translations';
import { createTranslator } from '@/lib/i18n/dictionary';

export const dynamic = 'force-dynamic';

const load = cache(async () => {
  const categories = await getActiveCategories().catch(() => null);
  const locale = await storefrontLocale();
  const dictionaries = await getDictionaries(locale, ['common', 'home']);
  return { categories, locale, dictionaries };
});
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, unknown>>;
}) {
  const { locale, dictionaries, categories: active } = await load();
  const categories =
    active && (await categoryCovers(active).catch(() => active));
  const t = createTranslator(dictionaries.common);
  return localizedSEO({
    locale,
    locales: await siteLanguages(),
    path: l => catalogPath(l, 'categories'),
    title: t('categoriesDescription'),
    description: t('categoriesSubtitle') || t('categoriesDescription'),
    noindex:
      !categories ||
      !!(await storedMarket()) ||
      Object.keys(await searchParams).length > 0,
  });
}
export default async function CategoriesPage() {
  const { locale, dictionaries, categories: active } = await load();
  const categories =
    active && (await categoryCovers(active).catch(() => active));
  const t = createTranslator(dictionaries.common);
  return (
    <div className="mx-auto max-w-7xl px-4 pt-4 pb-12 sm:px-6 sm:pt-7 lg:px-8">
      <h1 className="mb-6 text-lg font-semibold sm:text-3xl">
        {createTranslator(dictionaries.home)('shopByCategory')}
      </h1>
      {!categories ? (
        <p role="alert">
          <Link href={catalogPath(locale, 'categories')} prefetch={false}>
            {t('catalogRetry')}
          </Link>
        </p>
      ) : categories.length > 0 ? (
        <div className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-5 sm:gap-5 lg:grid-cols-6 xl:grid-cols-7">
          {categories.map(category => (
            <Link
              className="group hover:text-primary min-w-0 [overflow-wrap:anywhere]"
              key={category.id}
              href={catalogPath(locale, 'categories', category)}
            >
              <CategoryImage src={category.image} />
              <h2 className="mt-1.5 text-[13px] font-semibold sm:text-base">
                {category.name}
              </h2>
              <span className="text-muted-foreground mt-1 block text-[11px] sm:text-sm">
                {t('productsCount', { count: category.productCount })}
              </span>
              {category.description && (
                <span className="sr-only">{category.description}</span>
              )}
            </Link>
          ))}
        </div>
      ) : (
        <div className="py-16 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <Package className="h-8 w-8" aria-hidden="true" />
          </div>
          <h3 className="mb-2 text-lg font-semibold text-gray-900">
            {t('categoriesEmptyTitle')}
          </h3>
          <p className="text-gray-600">{t('categoriesEmptyDescription')}</p>
        </div>
      )}
    </div>
  );
}
