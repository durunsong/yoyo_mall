import { canonicalStoreLink } from '@/lib/i18n/locale';
import { tracked } from '@/lib/server/audit-route';
import { audit } from '@/lib/server/admin-audit';
import { revalidateHome } from '@/lib/server/revalidate';
import { safeHomeUrl } from '@/lib/i18n/campaign';
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { isAdmin } from '@/lib/authz';
import prisma from '@/lib/prisma';

/**
 * GET /api/admin/home-banners
 * 获取所有轮播图
 */
export async function GET() {
  try {
    // 验证管理员权限
    const session = await auth();
    if (!session?.user?.id || !isAdmin(session.user.role)) {
      return NextResponse.json(
        { success: false, error: '无权限访问' },
        { status: 403 },
      );
    }

    const banners = await prisma.homeBanner.findMany({
      orderBy: { sortOrder: 'asc' },
    });

    return NextResponse.json({
      success: true,
      data: banners,
    });
  } catch (error) {
    console.error('获取轮播图失败:', error);
    return NextResponse.json(
      { success: false, error: '获取轮播图失败' },
      { status: 500 },
    );
  }
}

/**
 * POST /api/admin/home-banners
 * 创建轮播图
 */
async function handlePOST(request: NextRequest) {
  try {
    // 验证管理员权限
    const session = await auth();
    if (!session?.user?.id || !isAdmin(session.user.role)) {
      return NextResponse.json(
        { success: false, error: '无权限访问' },
        { status: 403 },
      );
    }

    const body = await request.json();
    const { imageUrl, linkUrl, altText, sortOrder, isActive } = body;

    if (!safeHomeUrl(imageUrl) || (linkUrl && !safeHomeUrl(linkUrl))) {
      return NextResponse.json(
        { success: false, error: '图片或跳转地址无效' },
        { status: 400 },
      );
    }

    const banner = await prisma.$transaction(async db => {
      const saved = await db.homeBanner.create({
        data: {
          imageUrl,
          linkUrl: linkUrl ? canonicalStoreLink(linkUrl.trim()) : '',
          altText: altText || '',
          sortOrder: sortOrder || 0,
          isActive: isActive !== undefined ? isActive : true,
        },
      });
      await audit(
        db,
        session.user.id,
        'banner.create',
        saved.id,
        saved.updatedAt.toISOString(),
      );
      return saved;
    });

    await revalidateHome();
    return NextResponse.json({
      success: true,
      data: banner,
    });
  } catch (error) {
    console.error('创建轮播图失败:', error);
    return NextResponse.json(
      { success: false, error: '创建轮播图失败' },
      { status: 500 },
    );
  }
}

/**
 * PATCH /api/admin/home-banners?id=...
 * 更新单条轮播图内容
 */
async function handlePATCH(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id || !isAdmin(session.user.role)) {
      return NextResponse.json(
        { success: false, error: '无权限访问' },
        { status: 403 },
      );
    }

    const id = new URL(request.url).searchParams.get('id');
    if (!id) {
      return NextResponse.json(
        { success: false, error: '缺少ID参数' },
        { status: 400 },
      );
    }

    const body = await request.json();
    const data: { imageUrl?: string; linkUrl?: string; altText?: string } = {};

    if (body.imageUrl !== undefined) {
      if (!safeHomeUrl(body.imageUrl)) {
        return NextResponse.json(
          { success: false, error: '图片或跳转地址无效' },
          { status: 400 },
        );
      }
      data.imageUrl = body.imageUrl.trim();
    }
    if (body.linkUrl && !safeHomeUrl(body.linkUrl)) {
      return NextResponse.json(
        { success: false, error: '无效跳转地址' },
        { status: 400 },
      );
    }
    if (body.linkUrl !== undefined) {
      data.linkUrl =
        typeof body.linkUrl === 'string' ? canonicalStoreLink(body.linkUrl.trim()) : '';
    }
    if (body.altText !== undefined) {
      data.altText =
        typeof body.altText === 'string' ? body.altText.trim() : '';
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { success: false, error: '没有可更新的字段' },
        { status: 400 },
      );
    }

    const banner = await prisma.$transaction(async db => {
      const saved = await db.homeBanner.update({
        where: { id },
        data,
      });
      await audit(
        db,
        session.user.id,
        'banner.update',
        saved.id,
        saved.updatedAt.toISOString(),
      );
      return saved;
    });

    await revalidateHome();
    return NextResponse.json({
      success: true,
      data: banner,
      message: '更新成功',
    });
  } catch (error) {
    console.error('更新轮播图失败:', error);
    return NextResponse.json(
      { success: false, error: '更新轮播图失败' },
      { status: 500 },
    );
  }
}

/**
 * PUT /api/admin/home-banners
 * 批量更新轮播图顺序
 */
async function handlePUT(request: NextRequest) {
  try {
    // 验证管理员权限
    const session = await auth();
    if (!session?.user?.id || !isAdmin(session.user.role)) {
      return NextResponse.json(
        { success: false, error: '无权限访问' },
        { status: 403 },
      );
    }

    const body = await request.json();
    const { banners } = body;

    if (!Array.isArray(banners)) {
      return NextResponse.json(
        { success: false, error: '数据格式错误' },
        { status: 400 },
      );
    }

    // 批量更新
    await prisma.$transaction(async db => {
      for (const banner of banners) {
        const saved = await db.homeBanner.update({
          where: { id: banner.id },
          data: { sortOrder: banner.sortOrder, isActive: banner.isActive },
        });
        await audit(
          db,
          session.user.id,
          'banner.sort',
          saved.id,
          saved.updatedAt.toISOString(),
        );
      }
    });

    await revalidateHome();
    return NextResponse.json({
      success: true,
      message: '更新成功',
    });
  } catch (error) {
    console.error('更新轮播图失败:', error);
    return NextResponse.json(
      { success: false, error: '更新轮播图失败' },
      { status: 500 },
    );
  }
}

/**
 * DELETE /api/admin/home-banners
 * 删除轮播图
 */
async function handleDELETE(request: NextRequest) {
  try {
    // 验证管理员权限
    const session = await auth();
    if (!session?.user?.id || !isAdmin(session.user.role)) {
      return NextResponse.json(
        { success: false, error: '无权限访问' },
        { status: 403 },
      );
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { success: false, error: '缺少ID参数' },
        { status: 400 },
      );
    }

    await prisma.$transaction(async db => {
      const saved = await db.homeBanner.delete({
        where: { id },
      });
      await audit(
        db,
        session.user.id,
        'banner.delete',
        saved.id,
        saved.updatedAt.toISOString(),
      );
      return saved;
    });

    await revalidateHome();
    return NextResponse.json({
      success: true,
      message: '删除成功',
    });
  } catch (error) {
    console.error('删除轮播图失败:', error);
    return NextResponse.json(
      { success: false, error: '删除轮播图失败' },
      { status: 500 },
    );
  }
}
export const POST = tracked(handlePOST);
export const PATCH = tracked(handlePATCH);
export const PUT = tracked(handlePUT);
export const DELETE = tracked(handleDELETE);
