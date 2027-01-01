import { translationLocales } from '@/lib/server/translation-locale';
import { tracked } from '@/lib/server/audit-route';
import { audit } from '@/lib/server/admin-audit';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import prisma from '@/lib/prisma';
import { fields, translationsSchema } from '@/lib/i18n/campaign';
import { campaignLanguages } from '@/lib/server/campaign';
import { revalidateHome } from '@/lib/server/revalidate';

const resourceSchema = z
  .string()
  .max(180)
  .regex(/^(?:detail|brand|(?:banner|announcement):[\w-]+)$/);
const bodySchema = z
  .object({
    resource: resourceSchema,
    revision: z.number().int().nonnegative(),
    translations: translationsSchema,
  })
  .strict();
function failure(error: unknown) {
  if (error instanceof z.ZodError || error instanceof SyntaxError)
    return Response.json({ error: '请检查文案和图片地址' }, { status: 400 });
  if (error && typeof error === 'object') {
    if ('status' in error && (error.status === 403 || error.status === 401))
      return Response.json({ error: '无权限访问' }, { status: error.status });
    if ('code' in error && (error.code === 'P2002' || error.code === 'P2025'))
      return Response.json(
        { error: '配置已变更，请刷新后重试' },
        { status: 409 },
      );
  }
  return Response.json({ error: '配置暂时不可用，请重试' }, { status: 503 });
}
export async function GET(request: Request) {
  try {
    await requireAdmin();
    if (new URL(request.url).searchParams.has('languages'))
      return Response.json(
        (await translationLocales()).map(e => e.code),
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    const resource = resourceSchema.parse(
      new URL(request.url).searchParams.get('resource'),
    );
    const row = await prisma.campaignCopy.findUnique({ where: { resource } });
    return Response.json({
      revision: row?.revision ?? 0,
      translations: row?.translations ?? {},
      fallback: (await campaignLanguages()).fallback,
    });
  } catch (error) {
    return failure(error);
  }
}
async function handlePUT(request: Request) {
  try {
    const { user } = await requireAdmin();
    const { resource, revision, translations } = bodySchema.parse(
      await request.json(),
    );
    const [kind, id] = resource.split(':');
    const allowed: readonly string[] =
      fields[kind as 'banner' | 'announcement' | 'detail' | 'brand'];
    if (
      Object.values(translations).some(copy =>
        Object.keys(copy ?? {}).some(key => !allowed.includes(key)),
      )
    )
      return Response.json({ error: '无效字段' }, { status: 400 });
    if (
      (kind === 'banner' &&
        !(await prisma.homeBanner.findUnique({
          where: { id },
          select: { id: true },
        }))) ||
      (kind === 'announcement' &&
        !(await prisma.announcement.findUnique({
          where: { id },
          select: { id: true },
        })))
    )
      return Response.json({ error: '原内容已删除' }, { status: 404 });
    const previous = revision
      ? await prisma.campaignCopy.findUnique({ where: { resource, revision } })
      : null;
    if (revision && !previous)
      return Response.json(
        { error: '配置已变更，请刷新后重试' },
        { status: 409 },
      );
    const merged = previous
      ? translationsSchema.parse(previous.translations)
      : {};
    for (const lang of ['zh-CN', 'en-US'] as const)
      if (translations[lang])
        merged[lang] = { ...merged[lang], ...translations[lang] };
    const row = await prisma.$transaction(async db => {
      const row = revision
        ? await db.campaignCopy.update({
            where: { resource, revision },
            data: { translations: merged, revision: { increment: 1 } },
          })
        : await db.campaignCopy.create({
            data: { resource, translations: merged },
          });
      await audit(db, user.id, 'campaign-copy', resource, row.revision);
      return row;
    });
    if (kind === 'detail') revalidatePath('/products/[id]', 'page');
    else if (kind === 'banner') await revalidateHome();
    else revalidatePath('/', 'layout');
    return Response.json({
      revision: row.revision,
      translations: row.translations,
    });
  } catch (error) {
    return failure(error);
  }
}
export const PUT = tracked(handlePUT, 'translations');
