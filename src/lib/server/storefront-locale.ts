import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { resolveLocale } from '@/lib/i18n/locale';
import { legacyLocale } from '@/lib/i18n/publication';
import { getSystemSettings } from './system-settings';

export const storefrontSettings = cache(() =>
  getSystemSettings({ requireDirectory: true }),
);
export const storefrontLocale = cache(async () => {
  const request = await headers();
  const choice = (await cookies()).get('locale')?.value;
  const settings = await storefrontSettings();
  return resolveLocale(
    request.get('x-storefront-home') ?? undefined,
    legacyLocale(choice),
    settings.defaultLanguage,
    settings.availableLanguages,
  );
});
