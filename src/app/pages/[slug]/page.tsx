import { cache } from 'react';
import { notFound } from 'next/navigation';
import { publicPages } from '@/lib/server/store-pages';
import { StoreArticle } from '@/components/content/store-article';
import { localizedSEO } from '@/components/seo/seo-metadata';
import { articleLanguages } from '@/lib/server/public-index';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, unknown>>;
};
const read = cache(async (slug: string) => {
  const {
    rows: [page],
  } = await publicPages(slug);
  if (!page) notFound();
  return page;
});
export async function generateMetadata({ params, searchParams }: Props) {
  const { slug } = await params;
  const page = await read(slug);
  const locales = (await articleLanguages()).get(slug) ?? [];
  if (page.scope !== 'store')
    return {
      robots: { index: false, follow: false },
      title: page.title,
      openGraph: null,
      twitter: null,
    };
  return localizedSEO({
    locale: page.locale,
    locales,
    title: page.title,
    description: page.body.slice(0, 180),
    image: page.image,
    path: l => `/${l}/pages/${encodeURIComponent(slug)}`,
    noindex: Object.keys(await searchParams).length > 0,
  });
}
export default async function Page({ params }: Props) {
  return <StoreArticle page={await read((await params).slug)} />;
}
