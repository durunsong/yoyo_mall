import { redirect } from 'next/navigation';
import { storefrontLocale } from '@/lib/server/storefront-locale';

export const dynamic = 'force-dynamic';

type Query = Record<string, string | string[] | undefined>;
export default async function RootPage({
  searchParams,
}: { searchParams?: Promise<Query> } = {}) {
  const locale = await storefrontLocale();
  const query = new URLSearchParams();
  for (const [key, values] of Object.entries((await searchParams) ?? {})) {
    if (values !== undefined) {
      for (const value of [values].flat()) query.append(key, value);
    }
  }
  redirect(`/${locale}${query.toString() ? `?${query}` : ''}`);
}
