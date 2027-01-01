import { publicRead } from '@/lib/server/public-cache';
/**
 * Footer配置公共API
 * 供前端Footer组件读取配置数据（无需权限验证）
 */

import { NextRequest, NextResponse } from 'next/server';
import { agreementSlugs, isAgreement } from '@/lib/agreements';
import { isLocale } from '@/lib/i18n/locale';
import {
  storefrontLocale,
  storefrontSettings,
} from '@/lib/server/storefront-locale';
import {
  serviceLanguages,
  translatedNavigation,
} from '@/lib/server/service-copy';
import { publicPages } from '@/lib/server/store-pages';
import { servicePublication } from '@/lib/server/store-service';
import { serviceReleases } from '@/lib/server/service-releases';
import { footerDestination } from '@/lib/navigation/support';
import prisma from '@/lib/prisma';

const cachedServices = publicRead(
  'public-services',
  ['services', 'settings', 'translations'],
  readServices,
);
async function readServices(
  locale: string,
  extended: boolean,
  agreement?: string,
) {
  // 并行获取所有Footer配置数据
  const [sections, contacts, socials, releases, languages] = await Promise.all([
    // 获取所有激活的区块及其链接
    prisma.footerSection.findMany({
      where: { isActive: true },
      include: {
        links: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
      orderBy: { sortOrder: 'asc' },
    }),
    // 获取所有激活的联系信息
    prisma.footerContact.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    }),
    // 获取所有激活的社交媒体链接
    prisma.footerSocial.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    }),
    serviceReleases(),
    extended
      ? serviceLanguages(prisma).then(rows =>
          rows.filter(e => e.state === 'published'),
        )
      : [],
  ]);

  const target = languages.find(e => e.code === locale && !isLocale(locale));
  const published = servicePublication(
    contacts,
    undefined,
    releases,
    'store',
    languages,
  );
  const navigation = target
    ? await translatedNavigation(prisma, target, sections)
    : sections;
  // Avoid caching converted PDF pages or sending them on unrelated routes.
  for (const code of Object.keys(published.policies)) {
    for (const slug of agreementSlugs) {
      if (
        slug !== agreement &&
        published.policies[code][slug]?.[0].startsWith('<article>')
      )
        delete published.policies[code][slug];
    }
  }
  return {
    sections: navigation,
    contacts: published.contacts,
    policies: published.policies,
    socials,
  };
}

/**
 * GET /api/footer-config
 * 获取所有Footer配置（区块、链接、联系信息、社交媒体）
 */
export async function GET(request: NextRequest) {
  try {
    const requested =
      request.nextUrl?.searchParams.get('locale') ??
      (request.url ? new URL(request.url).searchParams.get('locale') : null);
    const settings = await storefrontSettings();
    const locale =
      requested && isLocale(requested, settings.availableLanguages)
        ? requested
        : await storefrontLocale();
    const agreement = request.nextUrl?.searchParams.get('agreement') ?? '';
    const extended = !!settings.availableLanguages?.some(l => !isLocale(l));
    const [cached, pages] = await Promise.all([
      isAgreement(agreement)
        ? readServices(locale, extended, agreement)
        : cachedServices(locale, extended),
      publicPages(undefined, locale),
    ]);
    const published = { ...cached, policies: { ...cached.policies } };
    const fallback = settings.languageFallbacks?.[locale];
    if (
      !isLocale(locale) &&
      fallback &&
      settings.availableLanguages?.includes(fallback)
    ) {
      published.policies[locale] = {
        ...published.policies[fallback],
        ...published.policies[locale],
      };
    }
    for (const code of Object.keys(published.policies))
      if (
        settings.availableLanguages &&
        !settings.availableLanguages.includes(code)
      )
        delete published.policies[code];
    if (isAgreement(agreement)) {
      for (const code of Object.keys(published.policies))
        if (
          code !== locale &&
          published.policies[code][agreement]?.[0].startsWith('<article>')
        )
          delete published.policies[code][agreement];
    }
    return NextResponse.json(
      {
        sections: published.sections
          .map(section => ({
            ...section,
            links: section.links.filter(link => footerDestination(link.href)),
          }))
          .filter(section => section.links.length > 0),
        contacts: published.contacts,
        policies: published.policies,
        pages: pages.links,
        socials: published.socials,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json({ error: 'SERVICE_UNAVAILABLE' }, { status: 503 });
  }
}
