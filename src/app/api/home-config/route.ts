import { NextResponse } from 'next/server';
import { homeContent } from '@/lib/server/home-content';
import { activeHomeConfig } from '@/lib/server/storefront-home';

/**
 * GET /api/home-config
 * 前台获取首页配置（公开接口）
 */
export async function GET() {
  try {
    // 获取当前激活的配置
    const activeConfig = await activeHomeConfig();

    // 如果没有配置，返回空的默认结构
    if (!activeConfig) {
      return NextResponse.json({
        success: true,
        data: {
          modules: [],
        },
      });
    }

    const { blocks } = await homeContent(activeConfig.modules);
    return NextResponse.json({
      success: true,
      data: {
        modules: blocks.filter(block => !block.implicit),
      },
    });
  } catch (error) {
    console.error('获取首页配置失败:', error);
    return NextResponse.json(
      { success: false, error: '获取配置失败' },
      { status: 500 },
    );
  }
}
