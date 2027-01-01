import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/authz';
import { tracked } from '@/lib/server/audit-route';
import { previewProduct, releaseProduct } from '@/lib/server/product-release';
import { FieldError } from '@/lib/server/translation-publish';
import { flushReleases } from '@/lib/server/translation-refresh';
import { localeCode } from '@/lib/i18n/publication';
const revision = z.string().regex(/^[0-9a-f]{64}$/);
const selection = z
  .object({
    revision,
    groups: z
      .array(z.object({ locale: localeCode, revision }).strict())
      .max(100),
  })
  .strict();
async function handle(req: Request) {
  try {
    const { user } = await requireAdmin();
    const id = z
      .string()
      .min(1)
      .max(128)
      .parse(new URL(req.url).searchParams.get('id'));
    if (req.method === 'GET')
      return Response.json(
        await prisma.$transaction(db => previewProduct(db, id), {
          isolationLevel: 'RepeatableRead',
          timeout: 15000,
        }),
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    const command = selection.parse(await req.json());
    const receipt = await prisma.$transaction(
      db => releaseProduct(db, id, user.id, command),
      { isolationLevel: 'Serializable', timeout: 20000 },
    );
    return Response.json({
      receipt,
      pending: await flushReleases([receipt]).catch(() => 1),
    });
  } catch (e) {
    if (e instanceof FieldError)
      return Response.json({ error: e.message }, { status: 409 });
    const status =
      e instanceof z.ZodError || e instanceof SyntaxError
        ? 400
        : e instanceof Error && 'status' in e && typeof e.status === 'number'
          ? e.status
          : e instanceof Error &&
              'code' in e &&
              ['P2034', 'P2025', 'P2002'].includes(String(e.code))
            ? 409
            : 503;
    return Response.json(
      { error: status === 409 ? 'STALE' : 'UNAVAILABLE' },
      { status },
    );
  }
}
export const GET = handle;
export const POST = tracked(handle, 'catalog');
