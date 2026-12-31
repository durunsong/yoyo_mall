import { serviceKind } from '@/lib/server/service-copy';
import { validatedPolicy } from '@/lib/server/translation-memory';
import { version } from '@/lib/server/catalog-content';
import { scanQuery } from '@/lib/server/catalog-inventory';
import { localeCode } from '@/lib/i18n/publication';
import { requireTranslationLocale } from '@/lib/server/translation-locale';
import {
  publishTranslation,
  recordDecision,
} from '@/lib/server/translation-publish';
import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { tracked } from '@/lib/server/audit-route';
import { audit } from '@/lib/server/admin-audit';
import { inventory } from '@/lib/server/translation-inventory';
import { hasDictionaries } from '@/lib/server/translations';
import { flushReleases } from '@/lib/server/translation-refresh';
import { missingIdentity } from '@/lib/i18n/review';
const language = localeCode;
const key = z.string().regex(/^[a-f0-9]{64}$/);
const command = z
  .object({
    key,
    revision: key,
    action: z.enum(['draft', 'verify', 'publish']),
    text: z.string().trim().min(1).max(50000).optional(),
  })
  .strict();
function fail(status: number): never {
  throw Object.assign(new Error('TRANSLATION_ERROR'), { status });
}
async function handle(req: Request) {
  try {
    const { user } = await requireAdmin();
    const params = new URL(req.url).searchParams;
    const locale = language.parse(params.get('locale'));
    await requireTranslationLocale(locale);
    const scan = scanQuery(params);
    if (req.method === 'GET') {
      const [report, dictionary] = await Promise.all([
        prisma.$transaction(db => inventory(db, locale, scan), {
          isolationLevel: 'RepeatableRead',
        }),
        hasDictionaries(locale),
      ]);
      const id = params.get('key');
      const rows = id
        ? report.rows.filter(r => r.key === key.parse(id))
        : report.rows;
      return Response.json(
        { ...report, rows, dictionary },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    const cmd = command.parse(await req.json());
    if (
      scan &&
      (!scan.id || scan.scope !== 'preparation' || cmd.action !== 'draft')
    )
      fail(400);
    const refreshId = version(['manual', user.id, locale, cmd]);
    await prisma.$transaction(
      async db => {
        if (
          cmd.action === 'publish' &&
          (await db.translationRefresh.findUnique({ where: { id: refreshId } }))
        )
          return;
        const { rows } = await inventory(db, locale, scan);
        const row = rows.find(r => r.key === cmd.key);
        if (!row || row.revision !== cmd.revision) fail(409);
        const { resource, field, sourceVersion, liveVersion } = row;
        const id = { resource, field, locale };
        if (cmd.action === 'publish') {
          // Explicit manual confirmation, never a shortcut for generated or rejected copy.
          if (missingIdentity(resource, [{ field, text: row.candidate }], rows))
            fail(409);
          if (
            !row.catalog ||
            row.stale ||
            !row.candidate ||
            row.origin !== 'manual' ||
            row.review !== 'draft'
          )
            fail(409);
          await recordDecision(db, row, user.id, 'approve', row.candidate);
          await publishTranslation(db, row, user.id, row.candidate);
          await db.translationRefresh.create({
            data: { id: refreshId, locale, resources: [resource] },
          });
        } else {
          if (
            cmd.action === 'verify' &&
            (!row.original.trim() ||
              !row.published ||
              row.candidate ||
              !row.text.trim())
          )
            fail(409);
          if (
            cmd.action === 'draft' &&
            (!cmd.text ||
              (row.catalog && field !== 'description' && cmd.text.length > 500))
          )
            fail(400);
          if (
            cmd.action === 'draft' &&
            (row.catalog ||
              /^(promotion|mail|notice):/.test(resource) ||
              serviceKind.test(resource))
          )
            await validatedPolicy(db, row, cmd.text!);
          let verified = liveVersion;
          if (cmd.action === 'verify' && row.catalog) {
            await db.catalogTranslation.update({
              where: { resource_field_locale: id },
              data: { sourceVersion },
            });
            verified = version([row.text, true, sourceVersion]);
          }
          if (row.candidate)
            await recordDecision(
              db,
              {
                ...row,
                sourceVersion: (
                  await db.translationWork.findUniqueOrThrow({
                    where: { resource_field_locale: id },
                  })
                ).sourceVersion,
              },
              user.id,
              'prior-draft',
              row.candidate,
            );
          await recordDecision(
            db,
            { ...row, origin: 'manual' },
            user.id,
            cmd.action,
            cmd.action === 'verify' ? row.text : cmd.text!,
          );
          const values = {
            preparationKey: null,
            locked: true,
            origin: 'manual',
            sourceVersion,
            liveVersion: verified,
            ...(cmd.action === 'verify'
              ? { verifiedSource: sourceVersion, verifiedLive: verified }
              : {}),
            operator: user.id,
            state: cmd.action === 'draft' ? 'draft' : 'verified',
            draft: cmd.action === 'draft' ? cmd.text! : null,
          };
          await db.translationWork.upsert({
            where: { resource_field_locale: id },
            create: { ...id, ...values },
            update: { ...values, revision: { increment: 1 } },
          });
        }
        await audit(
          db,
          user.id,
          `translation.${locale}.${cmd.action}`,
          row.key,
          row.revision,
        );
      },
      { isolationLevel: 'Serializable' },
    );
    if (cmd.action === 'publish')
      await flushReleases([refreshId]).catch(() => 1);
    return Response.json({ success: true });
  } catch (error) {
    const status =
      error instanceof SyntaxError || error instanceof z.ZodError
        ? 400
        : error instanceof Error &&
            'status' in error &&
            typeof error.status === 'number'
          ? error.status
          : error instanceof Error &&
              'code' in error &&
              ['P2034', 'P2002', 'P2025'].includes(String(error.code))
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
