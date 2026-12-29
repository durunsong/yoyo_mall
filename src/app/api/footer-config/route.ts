/**
 * Footer配置公共API
 * 供前端Footer组件读取配置数据（无需权限验证）
 */

import { NextRequest, NextResponse } from 'next/server';
import { servicePublication } from '@/lib/server/store-service';
import { optionalInfo } from '@/lib/navigation/support';
import prisma from '@/lib/prisma';

/**
 * GET /api/footer-config
 * 获取所有Footer配置（区块、链接、联系信息、社交媒体）
 */
export async function GET(request: NextRequest) {
  try {
    // 并行获取所有Footer配置数据
    const [sections, contacts, socials] = await Promise.all([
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
    ]);

    const published = servicePublication(contacts);
    return NextResponse.json(
      {
        sections: sections
          .map(section => ({
            ...section,
            links: section.links.filter(
              link =>
                link.href.trim() &&
                link.href.trim() !== '#' &&
                !optionalInfo(link.href.trim()),
            ),
          }))
          .filter(section => section.links.length > 0),
        contacts: published.contacts,
        policies: published.policies,
        socials,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json({ error: 'SERVICE_UNAVAILABLE' }, { status: 503 });
  }
}
