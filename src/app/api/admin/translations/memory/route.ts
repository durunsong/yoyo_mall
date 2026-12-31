import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { localeCode } from '@/lib/i18n/publication';
import { allowedDraft } from '@/lib/i18n/draft-protection';
import { audit } from '@/lib/server/admin-audit';
import { tracked } from '@/lib/server/audit-route';
import { inventory } from '@/lib/server/translation-inventory';
import { plan } from '@/lib/server/translation-memory';
import { version } from '@/lib/server/catalog-content';
const query = z
  .object({
    locale: localeCode,
    kind: z.enum(['product', 'category']),
    id: z.string().regex(/^[\w-]{1,128}$/),
  })
  .strict();
const save = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
async function handle(req: Request) {
  try {
    const { user } = await requireAdmin();
    const { locale, kind, id } = query.parse(
      Object.fromEntries(new URL(req.url).searchParams),
    );
    const apply = req.method === 'POST' ? save.parse(await req.json()) : null;
    const results = await prisma.$transaction(
      async db => {
        const { rows } = await inventory(db, locale, {
          kind,
          id,
          scope: 'preparation',
          limit: 1,
        });
        const checks = [];
        let applied = false;
        for (const row of rows) {
          const { resource, field, original, sourceVersion, liveVersion } = row;
          const ref = { resource, field, locale };
          const label = { resource, field, original };
          if (!allowedDraft(row)) {
            checks.push({ ...label, reason: row.locked ? 'LOCKED' : 'SKIP' });
            continue;
          }
          try {
            const { key, match, reason } = await plan(db, row);
            const token = match
              ? version([key, row.key, row.revision, match.id])
              : null;
            if (match && apply && token === apply.token) {
              const data = {
                operator: user.id,
                sourceVersion,
                liveVersion,
                state: 'pending',
                locked: false,
                draft: match.text,
                origin: 'memory',
                preparationKey: key,
              };
              await db.translationWork.upsert({
                where: { resource_field_locale: ref },
                create: { ...ref, ...data },
                update: { ...data, revision: { increment: 1 } },
              });
              await audit(db, user.id, 'translation.memory', row.key, match.id);
              applied = true;
              checks.push({ ...label, reason: 'PENDING' });
            } else
              checks.push({
                ...label,
                reason,
                token,
                decision: match?.id,
                text: match?.text,
              });
          } catch (e) {
            if (!(e instanceof Error && /^(CONFLICT:|FORMAT$)/.test(e.message)))
              throw e;
            checks.push({ ...label, reason: e.message });
          }
        }
        if (apply && !applied)
          throw Object.assign(Error('STALE'), { status: 409 });
        return checks;
      },
      { isolationLevel: 'Serializable' },
    );
    return Response.json(results, {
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
              ['P2002', 'P2034'].includes(String(e.code))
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
