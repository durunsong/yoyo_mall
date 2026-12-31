import { localeCode } from '@/lib/i18n/publication';
import { requireTranslationLocale } from '@/lib/server/translation-locale';
import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { tracked } from '@/lib/server/audit-route';
import {
  draftingEnabled,
  runDraft,
  startDrafts,
} from '@/lib/server/translation-drafts';
const locale = localeCode;
const batch = z.string().uuid();
const key = z.string().regex(/^[0-9a-f]{64}$/);
const command = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('start'),
      batch,
      locale,
      fields: z
        .array(z.object({ key, revision: key }).strict())
        .min(1)
        .max(30),
    })
    .strict(),
  z
    .object({
      action: z.literal('run'),
      batch,
      key,
      attempts: z.number().int().nonnegative(),
    })
    .strict(),
]);
async function items(operator: string, batch: string) {
  return prisma.translationTask.findMany({
    where: { operator, batch },
    select: {
      batch: true,
      key: true,
      resource: true,
      field: true,
      locale: true,
      state: true,
      error: true,
      attempts: true,
      receipt: true,
      provider: true,
      usageUnits: true,
    },
    orderBy: { key: 'asc' },
  });
}
async function handle(req: Request) {
  try {
    const {
      user: { id },
    } = await requireAdmin();
    if (req.method === 'GET') {
      const params = new URL(req.url).searchParams;
      const language = locale.parse(params.get('locale'));
      await requireTranslationLocale(language);
      const recent = await prisma.translationTask.groupBy({
        by: ['batch'],
        where: {
          operator: id,
          locale: language,
          state: { not: 'done' },
          OR: [{ error: null }, { error: { not: 'STALE' } }],
        },
        _max: { updatedAt: true },
        orderBy: { _max: { updatedAt: 'desc' } },
        take: 10,
      });
      return Response.json(
        {
          enabled: draftingEnabled(),
          batches: await Promise.all(recent.map(r => items(id, r.batch))),
        },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    if (!draftingEnabled())
      return Response.json({ error: 'DISABLED' }, { status: 503 });
    const cmd = command.parse(await req.json());
    if (cmd.action === 'start') {
      await requireTranslationLocale(cmd.locale);
      await startDrafts(id, cmd.batch, cmd.locale, cmd.fields);
    } else await runDraft(id, cmd.batch, cmd.key, cmd.attempts);
    return Response.json(await items(id, cmd.batch));
  } catch (e) {
    const status =
      e instanceof z.ZodError || e instanceof SyntaxError
        ? 400
        : e instanceof Error && 'status' in e && typeof e.status === 'number'
          ? e.status
          : e instanceof Error &&
              'code' in e &&
              ['P2034', 'P2002'].includes(String(e.code))
            ? 409
            : 503;
    return Response.json(
      { error: status === 409 ? 'STALE' : 'UNAVAILABLE' },
      { status },
    );
  }
}
export const GET = handle;
export const POST = tracked(handle);
