import { tracked } from '@/lib/server/audit-route';
import { audit } from '@/lib/server/admin-audit';
import type { Prisma } from '@prisma/client';
import { prepareModules } from '@/lib/admin/campaign-modules';
import { campaignLanguages } from '@/lib/server/campaign';
import { revalidateHome } from '@/lib/server/revalidate';
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { isAdmin } from '@/lib/authz';
import prisma from '@/lib/prisma';
import type { HomePageConfig, HomePageModule } from '@/types/home-config';

const conflict = () =>
  NextResponse.json(
    { success: false, error: '配置已变更，请刷新后重试' },
    { status: 409 },
  );

const parseModules = (data: unknown): HomePageModule[] => {
  if (Array.isArray(data)) {
    return data as HomePageModule[];
  }
  return [];
};

/**
 * GET /api/admin/home-config
 * 获取首页配置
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

    const { fallback } = await campaignLanguages();
    // 获取当前激活的配置
    const activeConfig = await prisma.homeConfig.findFirst({
      where: { isActive: true },
      orderBy: { updatedAt: 'desc' },
    });

    if (!activeConfig) {
      // 如果没有配置，返回默认配置结构
      return NextResponse.json({
        success: true,
        fallback,
        data: {
          id: '',
          name: '默认首页配置',
          isActive: true,
          modules: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        } satisfies HomePageConfig,
      });
    }

    // 解析并返回配置
    const config: HomePageConfig = {
      id: activeConfig.id,
      name: '首页配置',
      isActive: activeConfig.isActive,
      modules: parseModules(activeConfig.modules),
      createdAt: activeConfig.createdAt,
      updatedAt: activeConfig.updatedAt,
    };

    return NextResponse.json({
      success: true,
      fallback,
      data: config,
    });
  } catch (error) {
    console.error('获取首页配置失败:', error);
    return NextResponse.json(
      { success: false, error: '获取配置失败' },
      { status: 500 },
    );
  }
}

/**
 * POST /api/admin/home-config
 * 创建或更新首页配置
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
    const modules = prepareModules(body.modules);

    if (!modules) {
      return NextResponse.json(
        { success: false, error: '模块配置格式错误' },
        { status: 400 },
      );
    }

    const newConfig = await prisma.$transaction(async db => {
      await db.homeConfig.updateMany({
        where: { isActive: true },
        data: { isActive: false },
      });
      const saved = await db.homeConfig.create({
        data: {
          isActive: true,
          modules: modules as unknown as Prisma.InputJsonArray,
        },
      });
      await audit(
        db,
        session.user.id,
        'home.create',
        saved.id,
        saved.updatedAt.toISOString(),
      );
      return saved;
    });

    await revalidateHome();
    return NextResponse.json({
      success: true,
      data: {
        id: newConfig.id,
        name: '首页配置',
        isActive: newConfig.isActive,
        modules: parseModules(newConfig.modules),
        createdAt: newConfig.createdAt,
        updatedAt: newConfig.updatedAt,
      } satisfies HomePageConfig,
    });
  } catch (error) {
    console.error('保存首页配置失败:', error);
    return NextResponse.json(
      { success: false, error: '保存配置失败' },
      { status: 500 },
    );
  }
}

/**
 * PUT /api/admin/home-config
 * 更新现有配置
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
    const { id } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, error: '缺少配置ID' },
        { status: 400 },
      );
    }

    const current = await prisma.homeConfig.findUnique({
      where: { id, isActive: true },
    });
    if (
      !current ||
      (body.updatedAt && current.updatedAt.toISOString() !== body.updatedAt)
    ) {
      return conflict();
    }
    const modules = prepareModules(body.modules, parseModules(current.modules));
    if (!modules)
      return NextResponse.json(
        { success: false, error: '请检查模块标识、图片或跳转地址' },
        { status: 400 },
      );

    // 更新配置
    const updatedConfig = await prisma.$transaction(async db => {
      const saved = await db.homeConfig.update({
        where: { id, updatedAt: current.updatedAt, isActive: true },
        data: {
          modules: modules as unknown as Prisma.InputJsonArray,
          updatedAt: new Date(),
        },
      });
      await audit(
        db,
        session.user.id,
        'home.update',
        saved.id,
        saved.updatedAt.toISOString(),
      );
      return saved;
    });

    await revalidateHome();
    return NextResponse.json({
      success: true,
      data: {
        id: updatedConfig.id,
        name: '首页配置',
        isActive: updatedConfig.isActive,
        modules: parseModules(updatedConfig.modules),
        createdAt: updatedConfig.createdAt,
        updatedAt: updatedConfig.updatedAt,
      } satisfies HomePageConfig,
    });
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'P2025'
    )
      return conflict();
    console.error('更新首页配置失败:', error);
    return NextResponse.json(
      { success: false, error: '更新配置失败' },
      { status: 500 },
    );
  }
}
export const POST = tracked(handlePOST);
export const PUT = tracked(handlePUT);
