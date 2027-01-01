import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import { audit, currentRole } from '@/lib/server/admin-audit';
import { tracked } from '@/lib/server/audit-route';
import { prisma } from '@/lib/prisma';
import { isLocale } from '@/lib/i18n/locale';
import { localeCode, directory } from '@/lib/i18n/publication';
import { validatePack, fillMissing } from '@/lib/i18n/language-pack';
import { basePack, releasedPack } from '@/lib/server/translations';
import { revalidatePath } from 'next/cache';

const command = z.discriminatedUnion('action', [
  z
    .object({ action: z.literal('import'), content: z.record(z.string(), z.unknown()) })
    .strict(),
  z
    .object({
      action: z.literal('publish'),
      id: z.string().cuid(),
      revision: z.number().int().nonnegative(),
    })
    .strict(),
]);
const headers = { 'Cache-Control': 'private, no-store' };
function json(value: unknown, status = 200) {
  return Response.json(value, { headers, status });
}
function fail(status: number): never {
  throw Object.assign(new Error('PACK'), { status });
}

async function handle(request: Request) {
  try {
    const { user } = await requireAdmin();
    if ((await currentRole(user.id, user.role)) === 'CUSTOMER') fail(403);
    const params = new URL(request.url).searchParams;
    const locale = localeCode.parse(params.get('locale'));
    if (isLocale(locale)) fail(400);
    const contentLength = Number(request.headers.get('content-length'));
    if (contentLength > 1024 * 1024) fail(413);
    const raw = request.method === 'POST' ? await request.text() : '';
    if (Buffer.byteLength(raw) > 1024 * 1024) fail(413);
    const cmd =
      request.method === 'POST' ? command.parse(JSON.parse(raw)) : null;
    const reference = await basePack();
    const result = await prisma.$transaction(
      async db => {
        const settings = await db.systemSettings.findUnique({
          where: { id: 'global' },
          select: { languageDirectory: true, defaultLanguage: true },
        });
        const catalog = directory(
          settings?.languageDirectory,
          settings?.defaultLanguage,
        );
        const entry = catalog.editable.find(e => e.code === locale);
        if (!entry) fail(400);
        if (!cmd && params.has('template')) return json(reference);
        const head = await db.languagePackHead.findUnique({
          where: { locale },
        });
        let id = params.get('id') ?? head?.packId;
        if (cmd?.action === 'import') {
          const report = validatePack(reference, cmd.content);
          if (report.errors.length)
            return json({ ...report, dictionaries: undefined }, 422);
          const pack = await db.languagePack.create({
            data: {
              locale,
              content:
                cmd.content as import('@prisma/client').Prisma.InputJsonObject,
            },
          });
          id = pack.id;
          await audit(db, user.id, 'language.import', locale, id);
        }
        if (cmd?.action === 'publish') {
          if (cmd.revision !== (head?.revision ?? 0)) fail(409);
          id = cmd.id;
        }
        const pack = id
          ? await db.languagePack.findFirst({ where: { locale, id } })
          : null;
        if (id && !pack) fail(404);
        const report = pack ? validatePack(reference, pack.content) : null;
        if (cmd?.action === 'publish') {
          if (!report || report.errors.length) fail(422);
          if (!head)
            await db.languagePackHead.create({
              data: { locale, packId: cmd.id },
            });
          else
            await db.languagePackHead.update({
              where: { locale, revision: cmd.revision },
              data: { packId: cmd.id, revision: { increment: 1 } },
            });
          await audit(db, user.id, 'language.publish', locale, cmd.id);
        }
        const versions = await db.languagePack.findMany({
          where: { locale },
          orderBy: { createdAt: 'desc' },
          select: { id: true, createdAt: true },
        });
        const requested = entry.fallback ?? catalog.defaultLanguage;
        const fallback =
          requested !== locale && catalog.available.includes(requested)
            ? requested
            : 'en-US';
        if (report?.missing.length && fallback !== 'en-US') {
          const values = isLocale(fallback)
            ? await basePack(fallback)
            : (await releasedPack(fallback))?.dictionaries;
          if (values)
            report.dictionaries = fillMissing(
              report.dictionaries,
              values,
              report.missing,
            );
        }
        return json({
          versions,
          id,
          revision: (head?.revision ?? 0) + (cmd?.action === 'publish' ? 1 : 0),
          live: cmd?.action === 'publish' ? cmd.id : head?.packId,
          report,
          fallback,
        });
      },
      { isolationLevel: 'Serializable' },
    );
    if (result.ok && cmd?.action === 'publish') revalidatePath('/', 'layout');
    return result;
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
              ['P2034', 'P2025', 'P2002'].includes(String(error.code))
            ? 409
            : 503;
    return json(
      { error: status === 409 ? 'STALE' : 'INVALID_OR_UNAVAILABLE' },
      status,
    );
  }
}
export const GET = tracked(handle);
export const POST = tracked(handle, 'packs');
