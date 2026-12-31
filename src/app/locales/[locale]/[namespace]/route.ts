import { legacyLocale } from '@/lib/i18n/publication';
import { isLocale } from '@/lib/i18n/locale';
import { storefrontSettings } from '@/lib/server/storefront-locale';
import {
  dictionarySnapshot,
  storefrontNamespaces,
} from '@/lib/server/translations';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ locale: string; namespace: string }> },
) {
  const { locale, namespace } = await params;
  const code = legacyLocale(locale);
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!code || !storefrontNamespaces.includes(namespace))
    return new Response(null, { status: 404, headers });
  const settings = await storefrontSettings();
  if (!isLocale(code, settings.availableLanguages))
    return new Response(null, { status: 404, headers });
  const { version, dictionaries } = await dictionarySnapshot(code, [namespace]);
  if (!isLocale(code) && version === 'builtin')
    return new Response(null, { status: 404, headers });
  return Response.json(dictionaries[namespace], {
    headers: { ...headers, 'X-Language-Version': version },
  });
}
