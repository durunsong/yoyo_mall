import { tracked } from '@/lib/server/audit-route';
import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { writePage } from '@/lib/server/store-pages';
import { shoppingPreferences } from '@/lib/server/shopping-preferences';
import { revalidatePath } from 'next/cache';
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex',
};
function failure(e: unknown) {
  const fail = (status: number, error: string) =>
    Response.json({ error }, { status, headers });
  if (e instanceof z.ZodError || e instanceof SyntaxError)
    return fail(400, '请检查页面路径、正文、图片和替代文本，不能使用保留路径');
  if (e instanceof Error && e.message === 'MARKET')
    return fail(400, '市场不可用');
  if (e && typeof e === 'object') {
    if ('status' in e && (e.status === 401 || e.status === 403))
      return fail(e.status, '无权操作');
    if ('code' in e && ['P2025', 'P2002', 'P2034'].includes(String(e.code)))
      return fail(409, '路径冲突或版本已更改，请重新加载');
  }
  return fail(503, '页面操作失败，请稍后重试');
}
export async function GET() {
  try {
    await requireAdmin();
    const { markets } = await shoppingPreferences();
    const pages = await prisma.storePage.findMany({
      include: { versions: { orderBy: { version: 'desc' } } },
      orderBy: { slug: 'asc' },
    });
    return Response.json({ pages, markets }, { headers });
  } catch (e) {
    return failure(e);
  }
}
async function handlePOST(request: Request) {
  try {
    const session = await requireAdmin();
    const result = await writePage(await request.json(), session.user.id);
    revalidatePath('/pages/' + result.slug);
    return Response.json(result, { headers });
  } catch (e) {
    return failure(e);
  }
}
export const POST = tracked(handlePOST, 'services');
