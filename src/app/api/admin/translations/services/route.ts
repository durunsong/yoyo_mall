import { reserve, markSent, settle } from '@/lib/server/translation-budget';
import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { localeCode } from '@/lib/i18n/publication';
import { audit, currentRole } from '@/lib/server/admin-audit';
import { tracked } from '@/lib/server/audit-route';
import { requireTranslationLocale } from '@/lib/server/translation-locale';
import {
  endpoints,
  mode,
  scope,
  isolated,
  choose,
  deliver,
} from '@/lib/server/translation-providers';
import { protect } from '@/lib/i18n/draft-protection';
const change = z
  .object({
    action: z.literal('save'),
    scope,
    mode,
    revision: z.number().int().nonnegative(),
  })
  .strict();
const trial = z.object({ action: z.literal('trial'), scope }).strict();
function fail(status: number): never {
  throw Object.assign(Error('UNAVAILABLE'), { status });
}
async function handle(req: Request) {
  try {
    const { user } = await requireAdmin();
    const locale = localeCode.parse(
      new URL(req.url).searchParams.get('locale'),
    );
    await requireTranslationLocale(locale);
    const canManage = (await currentRole(user.id, user.role)) === 'SUPER_ADMIN';
    const available = endpoints();
    if (req.method === 'POST') {
      if (!canManage) fail(403);
      const cmd = z
        .discriminatedUnion('action', [change, trial])
        .parse(await req.json());
      const ref = { locale, scope: cmd.scope },
        where = { locale_scope: ref };
      if (cmd.action === 'save') {
        if (
          cmd.mode !== 'manual' &&
          ((cmd.mode !== 'refine' && !available.fast) ||
            (cmd.mode !== 'economy' && !available.refine))
        )
          fail(409);
        await prisma.$transaction(
          async db => {
            const updated = cmd.revision
              ? await db.translationService.update({
                  where: { ...where, revision: cmd.revision },
                  data: { mode: cmd.mode, revision: { increment: 1 } },
                })
              : await db.translationService.create({
                  data: { ...ref, mode: cmd.mode },
                });
            if (
              (await audit(
                db,
                user.id,
                'translation.service.' + cmd.mode,
                locale + ':' + cmd.scope,
                updated.revision,
              )) !== 'SUPER_ADMIN'
            )
              fail(403);
          },
          { isolationLevel: 'Serializable' },
        );
      } else {
        const rule = await prisma.translationService.findUnique({ where });
        const [kind, field] =
          cmd.scope === 'catalog'
            ? ['product', 'name']
            : ['banner', 'buttonText'];
        const provider = choose(rule?.mode ?? 'manual', kind, field);
        if (!provider || !available[provider]) fail(409);
        const source = locale === 'zh-CN' ? 'en-US' : 'zh-CN';
        const sample = protect(
          `<b>IKEA AC-42 {{count}} 2.5 ${source === 'zh-CN' ? '书架' : 'Shelf'}</b>`,
          ['AC-42'],
        );
        const id = crypto.randomUUID();
        await prisma.$transaction(async db => {
          await db.$executeRaw`SELECT pg_advisory_xact_lock(134,144)`;
          const denied = await reserve(
            db,
            {
              batch: id,
              key: id,
              lane: provider,
              resource: 'trial:' + cmd.scope,
              locale,
            },
            id,
            new Date(),
            new Date(Date.now() + 30000),
          );
          if (denied) fail(429);
          await markSent(db, id);
          if (
            (await audit(
              db,
              user.id,
              'translation.trial.' + provider,
              id,
              rule!.revision,
              'PENDING',
            )) !== 'SUPER_ADMIN'
          )
            fail(403);
        });
        try {
          const result = await deliver(provider, {
            source,
            target: locale,
            context: kind + '.' + field,
            rows: [{ id, text: sample.text }],
          });
          await prisma.$transaction(db =>
            settle(db, id, 'accepted', result.units),
          );
          const text = sample.restore(result.rows[0].text);
          await prisma.$transaction(db =>
            audit(
              db,
              user.id,
              'translation.trial.' + provider,
              id,
              result.units,
            ),
          );
          return Response.json({
            provider,
            text,
            units: result.units,
            isolated: isolated(),
          });
        } catch (e) {
          const reason =
            e instanceof Error &&
            ['FORMAT', 'DENIED', 'RATE_LIMIT', 'UNKNOWN'].includes(e.message)
              ? e.message
              : 'UNKNOWN';
          await prisma.$transaction(db =>
            settle(
              db,
              id,
              ['DENIED', 'RATE_LIMIT'].includes(reason)
                ? 'rejected'
                : 'unknown',
            ),
          );
          await prisma.$transaction(db =>
            audit(
              db,
              user.id,
              'translation.trial.' + provider,
              id,
              rule!.revision,
              'FAILED',
              reason,
            ),
          );
          return Response.json({ error: reason }, { status: 502 });
        }
      }
    }
    const rules = await prisma.translationService.findMany({
      where: { locale },
    });
    return Response.json(
      {
        rules,
        canManage,
        isolated: isolated(),
        providers: Object.keys(available),
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (e) {
    const status =
      e instanceof z.ZodError || e instanceof SyntaxError
        ? 400
        : e instanceof Error && 'status' in e && typeof e.status === 'number'
          ? e.status
          : e instanceof Error &&
              'code' in e &&
              ['P2002', 'P2025', 'P2034'].includes(String(e.code))
            ? 409
            : 503;
    return Response.json({ error: 'UNAVAILABLE' }, { status });
  }
}
export const GET = handle;
export const POST = tracked(handle);
