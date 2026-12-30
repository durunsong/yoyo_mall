import { tracked } from '@/lib/server/audit-route';
import { audit } from '@/lib/server/admin-audit';
import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import prisma from '@/lib/prisma';
import { editableTopics, topics } from '@/lib/navigation/support';
import { servicePublication, usable } from '@/lib/server/store-service';
import { storeScope as scope } from '@/lib/server/service-releases';

const key = z
  .object({ locale: z.enum(['zh-CN', 'en-US']), slug: z.enum(editableTopics) })
  .strict();
const version = z.number().int().nonnegative();
const source = z.string().trim().min(1).max(240);
const commands = z.discriminatedUnion('action', [
  key.extend({
    action: z.literal('save'),
    revision: version,
    paragraphs: z.array(z.string().trim().min(1).max(5000)).max(3),
  }),
  key.extend({ action: z.literal('approve'), revision: version, source }),
  key.extend({ action: z.literal('withdraw'), revision: version }),
  z
    .object({
      action: z.literal('verify'),
      id: z.string().min(1).max(160),
      updatedAt: z.string().datetime(),
      source,
    })
    .strict(),
]);
const conflict = () =>
  Response.json({ error: '资料已更改，请重新加载后核对' }, { status: 409 });
function failure(e: unknown) {
  if (e instanceof SyntaxError || e instanceof z.ZodError)
    return Response.json(
      { error: '请检查语种、正文和审批来源' },
      { status: 400 },
    );
  if (e && typeof e === 'object') {
    if ('status' in e && (e.status === 401 || e.status === 403))
      return Response.json({ error: '无权访问' }, { status: e.status });
    if ('code' in e && (e.code === 'P2025' || e.code === 'P2002'))
      return conflict();
  }
  return Response.json(
    { error: '服务资料暂时不可用，请重试' },
    { status: 503 },
  );
}
export async function GET(request: Request) {
  try {
    await requireAdmin();
    const { locale, slug } = key.parse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    const row = await prisma.serviceRelease.findUnique({
      where: { scope_locale_slug: { scope, locale, slug } },
    });
    const published =
      servicePublication([], undefined, row ? [row] : [], scope).policies[
        locale
      ][slug] ?? [];
    return Response.json(
      {
        scope,
        revision: row?.revision ?? 0,
        paragraphs: row?.draft ?? published,
        published,
        source: row?.source,
        publishedVersion: row?.publishedVersion,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return failure(e);
  }
}
async function handlePUT(request: Request) {
  try {
    const { user } = await requireAdmin();
    const command = commands.parse(await request.json());
    return await prisma.$transaction(async db => {
      if (command.action === 'verify') {
        const { id, updatedAt, source } = command;
        const contact = await db.footerContact.findUnique({ where: { id } });
        if (!contact || contact.updatedAt.toISOString() !== updatedAt)
          return conflict();
        if (!contact.isActive || !usable(contact))
          return Response.json({ error: '联系资料不可用' }, { status: 400 });
        const ref = { scope, locale: 'und', slug: `contact:${id}` };
        const where = { scope_locale_slug: ref };
        const prior = await db.serviceRelease.findUnique({ where });
        const revision = (prior?.revision ?? 0) + 1;
        const data = {
          revision,
          publishedVersion: revision,
          source,
          approved: [updatedAt],
        };
        if (prior)
          await db.serviceRelease.update({
            where: { ...where, revision: prior.revision },
            data,
          });
        else await db.serviceRelease.create({ data: { ...ref, ...data } });
        await audit(db, user.id, 'service.verify', contact.id, revision);
        return Response.json({ revision });
      }
      const { slug, locale, revision, action } = command;
      const ref = { scope, locale, slug };
      const where = { scope_locale_slug: ref, revision };
      if (action === 'save') {
        const draft = command.paragraphs;
        if (draft.length !== topics[slug].length)
          return Response.json({ error: '请补齐全部正文' }, { status: 400 });
        if (!revision)
          await db.serviceRelease.create({ data: { ...ref, draft } });
        else
          await db.serviceRelease.update({
            where,
            data: { draft, revision: { increment: 1 } },
          });
      } else if (action === 'approve') {
        // Only approve the stored draft the operator reviewed, never request-provided paragraphs.
        const current = await db.serviceRelease.findUnique({ where });
        if (
          !current ||
          current.draft.length !== topics[slug].length ||
          current.draft.some(v => !v.trim())
        )
          return conflict();
        await db.serviceRelease.update({
          where,
          data: {
            approved: current.draft,
            source: command.source,
            publishedVersion: revision,
            revision: { increment: 1 },
          },
        });
      } else {
        const data = { approved: [], source: '', publishedVersion: 0 };
        if (!revision)
          await db.serviceRelease.create({ data: { ...ref, ...data } });
        else
          await db.serviceRelease.update({
            where,
            data: { ...data, revision: { increment: 1 } },
          });
      }
      await audit(
        db,
        user.id,
        `service.${action}`,
        `${locale}:${slug}`,
        revision + 1,
      );
      return Response.json({ revision: revision + 1 });
    });
  } catch (e) {
    return failure(e);
  }
}
export const PUT = tracked(handlePUT);
