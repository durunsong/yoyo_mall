import { notFound } from 'next/navigation';
import { storefrontLocale } from '@/lib/server/storefront-locale';
import StorefrontHome from '@/components/home/storefront-home';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  if ((await params).locale !== (await storefrontLocale())) notFound();
  return <StorefrontHome />;
}
