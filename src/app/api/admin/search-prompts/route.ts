import { aliasesConflict } from '@/lib/server/prompt-copy';
import { identifyPrompts } from '@/lib/server/prompt-identity';
import { translationLocales } from '@/lib/server/translation-locale';
import { automaticTargets } from '@/lib/server/translation-intents';
import { prepareCopy } from '@/lib/i18n/draft-protection';
import { inventory } from '@/lib/server/translation-inventory';
import { enqueue } from '@/lib/server/translation-drafts';
import { tracked } from '@/lib/server/audit-route';
import { audit } from '@/lib/server/admin-audit';
import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { configSchema, storedPromptSchema } from '@/lib/products/prompts';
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
        languages: (await translationLocales()).map(e => e.code),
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
    return await prisma.$transaction(
      async db => {
        const previous = await db.searchPromptConfig.findUnique({
          where: { id: 'global' },
        });
        if ((previous?.revision ?? 0) !== revision) return conflict();
        const old = previous
          ? identifyPrompts(storedPromptSchema.parse(previous.config)).items
          : [];
        const used = new Set(
          config.items.flatMap(item => (item.id ? [item.id] : [])),
        );
        for (const item of config.items) {
          const matches = old.filter(
            i =>
              !used.has(i.id) &&
              i.kind === item.kind &&
              i.target === item.target &&
              i.country === item.country &&
              !!i.recommend === !!item.recommend,
          );
          if (!item.id && matches.length > 1)
            return reply(
              { error: '同一目标有多个条目，请重新加载并保留条目标识。' },
              409,
            );
          item.id ??= matches[0]?.id ?? crypto.randomUUID();
          used.add(item.id);
        }
        if (await aliasesConflict(db, config))
          return reply({ error: '同一市场的搜索别名已被其他目标使用。' }, 409);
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
        for (const { locale } of await automaticTargets(db)) {
          const report = await inventory(db, locale, {
            kind: 'search',
            id: 'global',
            scope: 'published',
            limit: 1,
          });
          const fields = report.rows.filter(r => prepareCopy(r));
          if (fields.length)
            await enqueue(
              db,
              user.id,
              crypto.randomUUID(),
              locale,
              fields,
              undefined,
              'automatic',
              report,
            );
        }
        await audit(db, user.id, 'search-prompts', 'global', revision + 1);
        return reply({ revision: revision + 1, config });
      },
      { isolationLevel: 'Serializable', timeout: 15000 },
    );
  } catch (error) {
    if (error instanceof SyntaxError)
      return reply({ error: '请求格式错误' }, 400);
    if (
      error instanceof Error &&
      'status' in error &&
      (error.status === 401 || error.status === 403)
    )
      return reply({ error: '无管理权限' }, error.status);
    if (
      error instanceof Error &&
      'code' in error &&
      ['P2002', 'P2034'].includes(String(error.code))
    )
      return conflict();
    return reply({ error: '搜索配置暂不可用，请稍后重试。' }, 503);
  }
}
export const GET = handle;
export const PUT = tracked(handle, 'search');
