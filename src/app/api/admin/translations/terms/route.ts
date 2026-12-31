import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { localeCode } from '@/lib/i18n/publication';
import { audit } from '@/lib/server/admin-audit';
import { tracked } from '@/lib/server/audit-route';
import { requireTranslationLocale } from '@/lib/server/translation-locale';
import { memoryEnabled } from '@/lib/server/translation-memory';
const value = z
  .string()
  .trim()
  .max(100)
  .regex(/^[^<>⟦⟧{}\r\n]*$/);
const revision = z.number().int().positive();
const command = z
  .object({
    term: value.min(1),
    target: value,
    enabled: z.boolean(),
    previous: z.object({ id: revision, revision }).strict().optional(),
  })
  .strict();
async function handle(req: Request) {
  try {
    const { user } = await requireAdmin();
    const locale = localeCode.parse(
      new URL(req.url).searchParams.get('locale'),
    );
    await requireTranslationLocale(locale);
    const change =
      req.method === 'POST' ? command.parse(await req.json()) : null;
    const data = await prisma.$transaction(
      async db => {
        if (change) {
          const { previous, ...values } = change;
          const rule = previous
            ? await db.translationTerm.update({
                where: { ...previous, locale },
                data: { ...values, revision: { increment: 1 } },
              })
            : await db.translationTerm.create({ data: { locale, ...values } });
          await audit(
            db,
            user.id,
            'translation.term.' + (rule.enabled ? 'save' : 'disable'),
            String(rule.id),
            rule.revision,
          );
        }
        const rules = await db.translationTerm.findMany({
          where: { locale },
          orderBy: { id: 'asc' },
        });
        const memories = await db.translationDecision.count({
          where: { locale, memoryKey: { not: null } },
        });
        return { rules, memories, enabled: memoryEnabled() };
      },
      { isolationLevel: 'Serializable' },
    );
    return Response.json(data, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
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
    return Response.json(
      { error: status === 409 ? 'CONFLICT' : 'UNAVAILABLE' },
      { status },
    );
  }
}
export const GET = handle;
export const POST = tracked(handle);
