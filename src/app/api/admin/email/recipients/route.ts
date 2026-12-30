import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { audience, filters } from '@/lib/server/audiences';
const query = filters.extend({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(255).default(''),
  role: z.literal('CUSTOMER').optional(),
});
export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const parsed = query.safeParse(
      Object.fromEntries(request.nextUrl.searchParams),
    );
    if (!parsed.success)
      return Response.json(
        { success: false, error: '参数错误' },
        { status: 400 },
      );
    const { page, limit, search, tag, country, locale } = parsed.data;
    const result = await audience(prisma, { tag, country, locale });
    const rows = result.recipients.filter(
      p =>
        !search ||
        [p.name, p.email].some(s =>
          s.toLowerCase().includes(search.toLowerCase()),
        ),
    );
    const total = rows.length,
      totalPages = Math.max(1, Math.ceil(total / limit));
    return Response.json(
      {
        success: true,
        data: {
          recipients: rows
            .slice((page - 1) * limit, page * limit)
            .map(({ subscriberId: _, ...p }) => p),
          pagination: {
            page,
            limit,
            total,
            totalPages,
            hasMore: page < totalPages,
          },
        },
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (e) {
    const status =
      e instanceof Error && 'status' in e && typeof e.status === 'number'
        ? e.status
        : 503;
    return Response.json(
      { success: false, error: '收件人列表不可用' },
      { status },
    );
  }
}
