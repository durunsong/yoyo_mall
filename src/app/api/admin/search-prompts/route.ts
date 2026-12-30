import { tracked } from '@/lib/server/audit-route';
import { audit } from '@/lib/server/admin-audit';
import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { configSchema } from '@/lib/products/prompts';
import { readPrompts, targets } from '@/lib/server/search-prompts';
import { storefrontFields } from '@/lib/server/storefront-fields';

const payload = z
  .object({ revision: z.number().int().nonnegative(), config: configSchema })
  .strict();
const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
const conflict = () =>
  reply({ error: '搜索配置已更新，请重新加载后再保存。' }, 409);
async function handle(request: Request) {
  try {
    const { user } = await requireAdmin();
    if (!(await storefrontFields()).searchPrompts)
      return reply({ error: '请先升级搜索配置表。' }, 503);
    if (request.method === 'GET')
      return reply({
        ...(await readPrompts()),
        targets: await targets(),
        countries: (
          await prisma.marketConfig.findMany({
            where: { salesEnabled: true },
            select: { countryCode: true },
            orderBy: { countryCode: 'asc' },
          })
        ).map(m => m.countryCode),
      });
    const parsed = payload.safeParse(await request.json());
    if (!parsed.success)
      return reply(
        { error: '请检查名称、目标和排序。已启用的热搜不能共用别名。' },
        400,
      );
    const { config, revision } = parsed.data;
    for (const item of config.items) item.id ??= crypto.randomUUID();
    const available = await targets();
    const markets = await prisma.marketConfig.findMany({
      where: { salesEnabled: true },
      select: { countryCode: true },
    });
    if (
      config.items.some(
        i =>
          i.enabled &&
          ((i.country && !markets.some(m => m.countryCode === i.country)) ||
            (i.kind !== 'keyword' &&
              !available[i.kind].some(r => r.id === i.target))),
      )
    )
      return reply({ error: '目标已下架或不存在，请更换或停用该项。' }, 400);
    return await prisma.$transaction(async db => {
      if (revision === 0)
        await db.searchPromptConfig.create({
          data: { id: 'global', config, revision: 1 },
        });
      else {
        const updated = await db.searchPromptConfig.updateMany({
          where: { id: 'global', revision },
          data: { config, revision: { increment: 1 } },
        });
        if (!updated.count) return conflict();
      }
      await audit(db, user.id, 'search-prompts', 'global', revision + 1);
      return reply({ revision: revision + 1, config });
    });
  } catch (error) {
    if (error instanceof SyntaxError)
      return reply({ error: '请求格式错误' }, 400);
    if (
      error instanceof Error &&
      'status' in error &&
      (error.status === 401 || error.status === 403)
    )
      return reply({ error: '无管理权限' }, error.status);
    if (error instanceof Error && 'code' in error && error.code === 'P2002')
      return conflict();
    return reply({ error: '搜索配置暂不可用，请稍后重试。' }, 503);
  }
}
export const GET = handle;
export const PUT = tracked(handle);
