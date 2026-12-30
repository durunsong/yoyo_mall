import { NextResponse } from 'next/server';
import { homeContent, publishedHome } from '@/lib/server/home-content';

/**
 * GET /api/home-config
 * 前台获取首页配置（公开接口）
 */
export async function GET() {
  try {
    // 获取当前激活的配置
    const home = await publishedHome();
    const activeConfig = home.config;

    // 如果没有配置，返回空的默认结构
    if (!activeConfig) {
      return NextResponse.json({
        success: true,
        data: {
          modules: [],
        },
      });
    }

    const { blocks } = await homeContent(activeConfig.modules, home);
    return NextResponse.json(
      {
        success: true,
        data: {
          modules: blocks.filter(block => !block.implicit),
        },
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('获取首页配置失败:', error);
    return NextResponse.json(
      { success: false, error: '获取配置失败' },
      { status: 500 },
    );
  }
}
