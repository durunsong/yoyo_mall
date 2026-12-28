import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { resolveLocale } from '@/lib/i18n/locale';
import { getSystemSettings } from './system-settings';

export const storefrontLocale = cache(async () => {
  const request = await headers();
  const choice = (await cookies()).get('locale')?.value;
  return resolveLocale(
    request.get('x-storefront-home') ?? undefined,
    choice,
    (await getSystemSettings()).defaultLanguage,
  );
});
