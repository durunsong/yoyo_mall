import { localLink } from '@/lib/i18n/locale';
import { prisma } from '@/lib/prisma';
import { reviewedMerch } from '@/lib/server/merchandising';
import { publishedHome } from '@/lib/server/home-content';
import { frozenBanners } from '@/lib/server/home-release-store';
import { campaignLanguages } from '@/lib/server/campaign';
import { NextResponse } from 'next/server';
import { activeHomeBanners } from '@/lib/server/storefront-home';

/**
 * GET /api/home-banners
 * 前台获取首页轮播图（公开接口）
 */
export async function GET() {
  try {
    const { release } = await publishedHome();
    const { locale, fallback } = await campaignLanguages();
    const overlay = release && await reviewedMerch(prisma, locale, { modules: [], release });
    const banners = release
      ? frozenBanners(release, locale, fallback).map(b => ({ ...b, ...overlay?.get(`hero:${release.id}:${b.id}`) }))
      : await activeHomeBanners(locale);

    return NextResponse.json(
      {
        success: true,
        data: banners.map(b => ({ ...b, linkUrl: b.linkUrl ? localLink(locale, b.linkUrl) : b.linkUrl })),
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('获取轮播图失败:', error);
    return NextResponse.json(
      { success: false, error: '获取轮播图失败' },
      { status: 500 },
    );
  }
}
