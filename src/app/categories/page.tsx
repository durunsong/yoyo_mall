import { cache } from 'react';
import { localizedSEO } from '@/components/seo/seo-metadata';
import { siteLanguages } from '@/lib/server/public-index';
import { storedMarket } from '@/lib/server/shopping-preferences';
import { catalogPath } from '@/lib/i18n/locale';
import { storefrontLocale } from '@/lib/server/storefront-locale';
import Link from 'next/link';
import Image from 'next/image';
import { Package } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { getActiveCategories } from '@/lib/server/categories';
import { getDictionaries } from '@/lib/server/translations';
import { createTranslator } from '@/lib/i18n/dictionary';

export const dynamic = 'force-dynamic';

const load = cache(async () => {
  const categories = await getActiveCategories().catch(() => null);
  const locale = await storefrontLocale();
  const dictionaries = await getDictionaries(locale, ['common']);
  return { categories, locale, dictionaries };
});
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, unknown>>;
}) {
  const { locale, dictionaries, categories } = await load();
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
  const { locale, dictionaries, categories } = await load();
  const t = createTranslator(dictionaries.common);
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <p className="text-sm tracking-widest text-blue-600 uppercase">
            {t('categoryHeading')}
          </p>
          <h1 className="mb-3 text-3xl font-bold text-gray-900">
            {t('categoriesDescription')}
          </h1>
          <p className="max-w-2xl text-gray-600">
            {t('categoriesSubtitle') || t('categoriesDescription')}
          </p>
        </div>

        {!categories ? (
          <p role="alert">
            <Link href={catalogPath(locale, 'categories')} prefetch={false}>
              {t('catalogRetry')}
            </Link>
          </p>
        ) : categories.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {categories.map(category => (
              <Link
                key={category.id}
                href={catalogPath(locale, 'categories', category)}
              >
                <Card className="group h-full transition-shadow hover:shadow-lg">
                  <CardContent className="flex h-full flex-col p-6">
                    <div className="relative mb-4 flex h-16 w-16 items-center justify-center overflow-hidden rounded-lg bg-blue-100 text-blue-600 transition-colors group-hover:bg-blue-600 group-hover:text-white">
                      {category.image ? (
                        <Image
                          src={category.image}
                          alt=""
                          fill
                          className="object-cover"
                          sizes="64px"
                        />
                      ) : (
                        <Package className="h-8 w-8" />
                      )}
                    </div>
                    <h3 className="mb-2 text-lg font-semibold text-gray-900 group-hover:text-blue-600">
                      {category.name}
                    </h3>
                    {category.description && (
                      <p className="mb-4 line-clamp-3 text-sm text-gray-600">
                        {category.description}
                      </p>
                    )}
                    <Badge variant="secondary" className="mt-auto w-max">
                      {t('productsCount', {
                        count: category.productCount ?? 0,
                      })}
                    </Badge>
                  </CardContent>
                </Card>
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
    </div>
  );
}
