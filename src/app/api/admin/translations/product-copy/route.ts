import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/authz';
import { audit } from '@/lib/server/admin-audit';
import { tracked } from '@/lib/server/audit-route';
import { editableFields } from '@/lib/server/catalog-content';
import {
  copyVersion,
  withCopy,
  recordChanges,
} from '@/lib/server/translation-intents';

const input = z
  .object({
    revision: z.number().int().nonnegative(),
    original: z.string().length(64),
    name: z.string().trim().min(1).max(255),
    shortDesc: z.string().max(500),
    description: z.string().max(50000),
  })
  .strict();
async function handle(req: Request) {
  try {
    const { user } = await requireAdmin();
    const productId = z
      .string()
      .min(1)
      .max(128)
      .parse(new URL(req.url).searchParams.get('id'));
    const data = req.method === 'POST' ? input.parse(await req.json()) : null;
    return await prisma.$transaction(
      async db => {
        const live = await db.product.findUnique({
          where: { id: productId },
          select: {
            name: true,
            description: true,
            shortDesc: true,
            status: true,
          },
        });
        if (live?.status !== 'PUBLISHED')
          return Response.json({ error: 'NOT_LIVE' }, { status: 409 });
        const current = await db.productCopyDraft.findUnique({
          where: { productId },
        });
        const original = copyVersion(live),
          revision = current?.revision ?? 0;
        const conflict = () =>
          Response.json({ error: 'STALE' }, { status: 409 });
        if (current && current.original !== original) return conflict();
        if (!data) {
          const { name, description, shortDesc } = current ?? live;
          return Response.json(
            {
              name,
              description: description ?? '',
              shortDesc: shortDesc ?? '',
              revision,
              original,
            },
            { headers: { 'Cache-Control': 'private, no-store' } },
          );
        }
        if (data.original !== original || data.revision !== revision)
          return conflict();
        const fields = await editableFields(db, 'product', productId);
        const next = { ...data, operator: user.id, revision: revision + 1 };
        if (current)
          await db.productCopyDraft.update({
            where: { productId, revision },
            data: next,
          });
        else await db.productCopyDraft.create({ data: { productId, ...next } });
        await recordChanges(
          db,
          productId,
          user.id,
          current ? withCopy(fields, current) : fields,
          withCopy(fields, next),
        );
        await audit(
          db,
          user.id,
          'translation.source',
          productId,
          next.revision,
        );
        return Response.json({ ...data, revision: next.revision });
      },
      { isolationLevel: 'Serializable' },
    );
  } catch (e) {
    const status =
      e instanceof z.ZodError || e instanceof SyntaxError
        ? 400
        : e instanceof Error && 'status' in e && typeof e.status === 'number'
          ? e.status
          : e instanceof Error &&
              'code' in e &&
              ['P2002', 'P2034', 'P2025'].includes(String(e.code))
            ? 409
            : 503;
    return Response.json({ error: 'UNAVAILABLE' }, { status });
  }
}
export const GET = handle;
export const POST = tracked(handle);
