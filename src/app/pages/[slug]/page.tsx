import { notFound } from 'next/navigation';
import { publicPages } from '@/lib/server/store-pages';
import { StoreArticle } from '@/components/content/store-article';

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const {
    rows: [page],
  } = await publicPages(slug);
  if (!page) notFound();
  return <StoreArticle page={page} />;
}
