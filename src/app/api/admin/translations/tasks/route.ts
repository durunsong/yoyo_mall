import { localeCode } from '@/lib/i18n/publication';
import { requireTranslationLocale } from '@/lib/server/translation-locale';
import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { tracked } from '@/lib/server/audit-route';
import { draftingEnabled, startDrafts } from '@/lib/server/translation-drafts';
import { ceiling } from '@/lib/server/translation-budget';
import { controlTasks } from '@/lib/server/translation-jobs';
const locale = localeCode;
const batch = z.string().uuid();
const key = z.string().regex(/^[0-9a-f]{64}$/);
const command = z.union([
  z
    .object({
      action: z.literal('start'),
      productId: z
        .string()
        .regex(/^[\w-]{1,128}$/)
        .optional(),
      retranslate: z.boolean().optional(),
      batch,
      locale,
      fields: z
        .array(z.object({ key, revision: key }).strict())
        .min(1)
        .max(5000),
    })
    .strict(),
  z
    .object({
      action: z.enum(['pause', 'resume', 'retry', 'priority']),
      key: key.optional(),
      batch,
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
      paused: true,
      lane: true,
      receipt: true,
      provider: true,
      usageUnits: true,
      priority: true,
      decisionId: true,
      updatedAt: true,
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
      const productId = params.get('productId') ?? undefined;
      if (productId && params.get('summary') === '1') {
        const where = { productId, operator: id };
        const [jobs, intents] = await prisma.$transaction([
          prisma.translationTask.groupBy({
            by: ['locale', 'state'],
            where,
            _count: true,
            orderBy: [{ locale: 'asc' }, { state: 'asc' }],
          }),
          prisma.translationIntent.groupBy({
            by: ['locale'],
            where: { ...where, completedAt: null },
            _count: true,
            orderBy: { locale: 'asc' },
          }),
        ]);
        return Response.json(
          {
            summary: [
              ...jobs.map(({ locale, state, _count }) => ({
                locale,
                state,
                count: _count,
              })),
              ...intents.map(({ locale, _count }) => ({
                locale,
                state: 'waiting',
                count: _count,
              })),
            ],
          },
          { headers: { 'Cache-Control': 'private, no-store' } },
        );
      }
      const pending = productId
        ? await prisma.translationIntent.aggregate({
            where: {
              productId,
              operator: id,
              locale: language,
              completedAt: null,
            },
            _count: true,
            _sum: { failures: true },
          })
        : null;
      const recent = await prisma.translationTask.groupBy({
        by: ['batch'],
        where: {
          operator: id,
          productId,
          locale: language,
          batch: params.get('batch') ?? undefined,
        },
        _max: { updatedAt: true },
        orderBy: { _max: { updatedAt: 'desc' } },
        take: 10,
      });
      return Response.json(
        {
          enabled: draftingEnabled(),
          maximum: ceiling(),
          pendingIntents: pending?._count,
          failedAttempts: pending?._sum.failures ?? 0,
          batches: await Promise.all(recent.map(r => items(id, r.batch))),
        },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    const input = await req.json();
    if (input?.action !== 'pause' && !draftingEnabled())
      return Response.json({ error: 'DISABLED' }, { status: 503 });
    const cmd = command.parse(input);
    if (cmd.action === 'start') {
      await requireTranslationLocale(cmd.locale);
      if (cmd.retranslate && !cmd.productId)
        return Response.json({ error: 'PRODUCT_REQUIRED' }, { status: 400 });
      const actual = await startDrafts(
        id,
        cmd.batch,
        cmd.locale,
        cmd.fields,
        cmd.productId,
        cmd.retranslate ? 'retranslate' : 'start',
      );
      return Response.json(await items(id, actual));
    } else await controlTasks(id, cmd.batch, cmd.action, cmd.key);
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
