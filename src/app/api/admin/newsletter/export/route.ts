import { subscriptions } from '@/lib/server/audiences';
import { audit } from '@/lib/server/admin-audit';
/**
 * Newsletter 管理后台 API - 导出订阅者
 */

import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { isAdmin } from '@/lib/authz';

export async function GET() {
  try {
    const session = await auth();

    // 验证管理员权限
    if (!session?.user || !isAdmin(session.user.role)) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED', message: '需要管理员权限' },
        { status: 403 },
      );
    }

    const subscribers = await prisma.$transaction(async db => {
      const rows = [...(await subscriptions(db)).values()];
      await audit(
        db,
        session.user.id,
        'newsletter-export',
        'subscriptions',
        rows.length,
      );
      return rows;
    });
    const cell = (text: string) =>
      '"' +
      (/^[\s]*[=+@-]/.test(text) ? "'" : '') +
      text.replaceAll('"', '""') +
      '"';
    const csvHeaders = '邮箱,订阅时间,确认时间,来源\n';
    const csvRows = subscribers
      .map(row =>
        [
          row.email,
          row.subscribedAt.toISOString(),
          row.confirmedAt?.toISOString() ?? '',
          row.source ?? '',
        ]
          .map(cell)
          .join(','),
      )
      .join('\n');
    const csv = '\uFEFF' + csvHeaders + csvRows; // 添加 BOM 以支持中文

    return new NextResponse(csv, {
      headers: {
        'Cache-Control': 'private, no-store',
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="newsletter-subscribers-${new Date().toISOString().split('T')[0]}.csv"`,
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, error: 'INTERNAL_ERROR', message: '服务器内部错误' },
      { status: 500 },
    );
  }
}
