/**
 * Footer配置公共API
 * 供前端Footer组件读取配置数据（无需权限验证）
 */

import { NextRequest, NextResponse } from 'next/server';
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

/**
 * GET /api/footer-config
 * 获取所有Footer配置（区块、链接、联系信息、社交媒体）
 */
export async function GET(request: NextRequest) {
  try {
    const requested =
      request.nextUrl?.searchParams.get('locale') ??
      (request.url ? new URL(request.url).searchParams.get('locale') : null);
    // 并行获取所有Footer配置数据
    const [sections, contacts, socials, releases, pages] = await Promise.all([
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
      publicPages(undefined, requested ?? undefined),
    ]);

    const locale =
      requested && isLocale(requested) ? requested : await storefrontLocale();
    const settings = await storefrontSettings();
    const languages = settings.availableLanguages?.some(l => !isLocale(l))
      ? (await serviceLanguages(prisma)).filter(e => e.state === 'published')
      : [];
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
    // Read an explicitly configured, still approved fallback only. This never clears a launch blocker.
    if (
      target?.fallback &&
      settings.availableLanguages?.includes(target.fallback)
    ) {
      const policies = published.policies;
      policies[locale] = { ...policies[target.fallback], ...policies[locale] };
    }
    for (const code of Object.keys(published.policies))
      if (
        settings.availableLanguages &&
        !settings.availableLanguages.includes(code)
      )
        delete published.policies[code];
    return NextResponse.json(
      {
        sections: navigation
          .map(section => ({
            ...section,
            links: section.links.filter(link => footerDestination(link.href)),
          }))
          .filter(section => section.links.length > 0),
        contacts: published.contacts,
        policies: published.policies,
        pages: pages.links,
        socials,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json({ error: 'SERVICE_UNAVAILABLE' }, { status: 503 });
  }
}
