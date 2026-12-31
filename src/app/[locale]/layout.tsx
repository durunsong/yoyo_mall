import { notFound } from 'next/navigation';
import { storefrontLocale } from '@/lib/server/storefront-locale';

// A dynamic segment is never by itself authorization to render that locale.
export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  if ((await params).locale !== (await storefrontLocale())) notFound();
  return children;
}
