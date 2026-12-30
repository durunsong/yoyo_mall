import { storefrontFields } from './storefront-fields';
import { browserLanguage, preferenceKeys } from '@/lib/shopping-preferences';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { resolveLocale } from '@/lib/i18n/locale';
import { legacyLocale } from '@/lib/i18n/publication';
import { getSystemSettings } from './system-settings';

export const storefrontSettings = cache(() =>
  getSystemSettings({ requireDirectory: true }),
);
export const storefrontOwner = cache(async () => {
  if (!process.env.AUTH_SECRET && !process.env.NEXTAUTH_SECRET) return null;
  const { auth } = await import('@/lib/auth');
  return (await auth())?.user?.id ?? null;
});
export const storefrontLocale = cache(async () => {
  const request = await headers();
  const jar = await cookies();
  const owner = await storefrontOwner();
  const choice =
    jar.get(preferenceKeys(owner).locale)?.value ?? jar.get('locale')?.value;
  return requestLanguage(
    choice,
    request.get('accept-language'),
    request.get('x-storefront-home') ?? undefined,
  );
});

// Use the same first-visit language for SSR, cart review and order snapshots.
export async function requestLanguage(
  choice?: string,
  accept?: string | null,
  path?: string,
) {
  const settings = await storefrontSettings();
  const recommendation =
    accept &&
    settings.autoLanguageSwitch &&
    (await storefrontFields()).settings.languageDirectory
      ? browserLanguage(accept, settings.availableLanguages)
      : undefined;
  return resolveLocale(
    path,
    legacyLocale(choice),
    recommendation ?? settings.defaultLanguage,
    settings.availableLanguages,
  );
}
