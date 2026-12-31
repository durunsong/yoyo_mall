import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/authz';
import { localeCode } from '@/lib/i18n/publication';
import { moduleKind } from '@/lib/i18n/backfill';
import { tracked } from '@/lib/server/audit-route';
import {
  advanceBackfill,
  control,
  exportMissing,
  importCandidate,
} from '@/lib/server/translation-backfill';
import { requireTranslationLocale } from '@/lib/server/translation-locale';
const command = z.union([
  z
    .object({
      action: z.enum(['estimate', 'queue', 'pause', 'resume']),
      revision: z.number().int().nonnegative(),
    })
    .strict(),
  z.object({ action: z.literal('step') }).strict(),
  z
    .object({
      action: z.literal('import'),
      rows: z.array(z.unknown()).min(1).max(100),
    })
    .strict(),
]);
async function handle(req: Request) {
  try {
    const { user } = await requireAdmin();
    const params = new URL(req.url).searchParams;
    const locale = localeCode.parse(params.get('locale')),
      kind = moduleKind.parse(params.get('kind'));
    await requireTranslationLocale(locale);
    const scope = { operator: user.id, kind, locale };
    const reply = (value: unknown) =>
      Response.json(value, {
        headers: { 'Cache-Control': 'private, no-store' },
      });
    if (req.method === 'GET') {
      if (params.has('export'))
        return reply(
          await exportMissing(
            scope,
            z
              .string()
              .regex(/^[\w-]{1,128}$/)
              .optional()
              .parse(params.get('after') ?? undefined),
          ),
        );
      return reply(
        await prisma.translationBackfill.findUnique({
          where: { operator_locale_kind: scope },
        }),
      );
    }
    const body = await req.text();
    if (Buffer.byteLength(body) > 2000000)
      return Response.json({ error: 'SIZE' }, { status: 413 });
    const cmd = command.parse(JSON.parse(body));
    if (cmd.action === 'step') return reply(await advanceBackfill(scope));
    if (cmd.action === 'import') {
      const results = [];
      for (const [i, line] of cmd.rows.entries())
        results.push({
          line: i + 1,
          result: await importCandidate(scope, line),
        });
      return reply({ results });
    }
    return reply(await control(scope, cmd.action, cmd.revision));
  } catch (e) {
    const status =
      e instanceof SyntaxError || e instanceof z.ZodError
        ? 400
        : e instanceof Error && 'status' in e && typeof e.status === 'number'
          ? e.status
          : e instanceof Error &&
              'code' in e &&
              ['P2002', 'P2025', 'P2034'].includes(String(e.code))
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
