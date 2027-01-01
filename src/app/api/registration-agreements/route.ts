import { agreementSlugs } from '@/lib/agreements';
import { isLocale } from '@/lib/i18n/locale';
import { storefrontSettings } from '@/lib/server/storefront-locale';
import { serviceLanguages } from '@/lib/server/service-copy';
import prisma from '@/lib/prisma';
import { serviceTitle } from '@/lib/navigation/support';
import { serviceReleases, storeScope } from '@/lib/server/service-releases';
import { servicePublication } from '@/lib/server/store-service';

export async function GET(request: Request) {
  const locale = new URL(request.url).searchParams.get('locale');
  if (!locale) return new Response(null, { status: 400 });
  const headers = { 'Cache-Control': 'private, no-store' };
  try {
    const settings = await storefrontSettings();
    if (!isLocale(locale, settings.availableLanguages))
      return new Response(null, { status: 400 });
    const extended = !isLocale(locale);
    const languages = extended
      ? (await serviceLanguages(prisma)).filter(l => l.state === 'published')
      : [];
    const releases = await serviceReleases(
      storeScope,
      extended ? undefined : locale,
    );
    const { policies } = servicePublication(
      [],
      undefined,
      releases,
      storeScope,
      languages,
    );
    const fallback = extended && settings.languageFallbacks?.[locale];
    const agreements = agreementSlugs.map(slug => ({
      title: serviceTitle(slug, locale),
      body:
        policies[locale]?.[slug]?.[0] ??
        (fallback && settings.availableLanguages?.includes(fallback)
          ? policies[fallback]?.[slug]?.[0]
          : undefined),
    }));
    if (agreements.every(item => item.body))
      return Response.json(agreements, { headers });
  } catch {
    // An incomplete set cannot be presented for consent.
  }
  return new Response(null, { status: 503, headers });
}
