import { reviewedRelease } from '@/lib/server/release-copy';
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { isAdmin } from '@/lib/admin-access';
import { prisma } from '@/lib/prisma';
import { prepareModules } from '@/lib/admin/campaign-modules';
import { homeContent } from '@/lib/server/home-content';
import { catalogScope } from '@/lib/server/catalog-prices';
import { eligibleCurrency, marketOptions } from '@/lib/server/sales-market';
import { storefrontSettings } from '@/lib/server/storefront-locale';
import { isLocale } from '@/lib/i18n/locale';
import { campaignLanguages } from '@/lib/server/campaign';
import { getDictionaries, namespaces } from '@/lib/server/translations';

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || !isAdmin(session.user.role))
    return NextResponse.json({ success: false }, { status: 403 });
  const body = await request.json().catch(() => null);
  const bad = () => NextResponse.json({ success: false }, { status: 400 });
  if (
    body?.id &&
    (typeof body.id !== 'string' || !Number.isSafeInteger(body.revision))
  )
    return bad();
  const snapshot =
    typeof body?.id === 'string'
      ? await prisma.homeRelease.findUnique({
          where: { id: body.id, revision: body.revision },
        })
      : undefined;
  const release = snapshot
    ? await reviewedRelease(prisma, snapshot)
    : undefined;
  if (body?.id && !release) return bad();
  const modules = prepareModules(release?.modules ?? body?.modules);
  if (
    !modules ||
    (body.locale &&
      !isLocale(body.locale, (await storefrontSettings()).availableLanguages))
  )
    return bad();
  if (body.at !== undefined) {
    const at = typeof body.at === 'string' ? Date.parse(body.at) : NaN;
    if (
      !release ||
      !Number.isFinite(at) ||
      release.withdrawnAt ||
      at < release.startsAt.getTime() ||
      at >= release.endsAt.getTime() ||
      (release.scope !== 'store' && release.scope !== body.country)
    )
      return bad();
  }
  const { locale } = await campaignLanguages(body.locale);
  let scope = await catalogScope();
  if (body.country === 'store') scope = null;
  else if (body.country) {
    if (typeof body.country !== 'string') return bad();
    const market = await prisma.marketConfig.findUnique({
      where: { countryCode: body.country },
      include: { shippingZones: true },
    });
    if (!market || !eligibleCurrency(market, marketOptions(market).preferred))
      return bad();
    scope = await catalogScope(
      new URLSearchParams({
        marketId: market.id,
        currency: marketOptions(market).preferred,
      }),
    );
  }
  return NextResponse.json(
    {
      success: true,
      data: await homeContent(modules, {
        scope,
        locale,
        release: release ?? undefined,
        preview: true,
      }),
      locale,
      dictionaries: await getDictionaries(locale, namespaces),
    },
    {
      headers: {
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    },
  );
}
