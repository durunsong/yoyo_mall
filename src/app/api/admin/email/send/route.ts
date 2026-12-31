import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/authz';
import { tracked } from '@/lib/server/audit-route';
import { CampaignError, edition } from '@/lib/email/campaign-template';
import {
  mailOptions,
  saveMailSource,
  approve,
  dispatch,
  prepare,
  reconcile,
} from '@/lib/server/campaigns';
const id = z.string().uuid();
const source = z
  .object({
    couponId: z.string().min(1),
    locale: z.enum(['en-US', 'zh-CN']),
    revision: z.number().int().nonnegative(),
    subject: z.string().max(150),
    body: z.string().max(20000),
  })
  .strict();
const command = z.discriminatedUnion('action', [
  z.object({ action: z.literal('preview'), id, input: edition }).strict(),
  z
    .object({
      action: z.literal('approve'),
      id,
      complianceAccepted: z.literal(true),
    })
    .strict(),
  z
    .object({ action: z.literal('send'), id, first: z.string().min(1) })
    .strict(),
  z
    .object({
      action: z.literal('retry'),
      id,
      item: z.string().min(1),
      attempt: z.number().int().positive(),
    })
    .strict(),
  z
    .object({ action: z.literal('check'), id, item: z.string().min(1) })
    .strict(),
]);
async function handle(request: Request) {
  try {
    const { user } = await requireAdmin();
    if (request.method === 'GET')
      return Response.json(
        await mailOptions(
          z
            .string()
            .min(1)
            .parse(new URL(request.url).searchParams.get('couponId')),
        ),
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    if (request.method === 'PUT')
      return Response.json(
        await saveMailSource(user.id, source.parse(await request.json())),
      );
    const c = command.parse(await request.json());
    const data =
      c.action === 'preview'
        ? await prepare(user.id, c.id, c.input)
        : c.action === 'approve'
          ? await approve(user.id, c.id)
          : c.action === 'check'
            ? await reconcile(user.id, c.id, c.item)
            : await dispatch(
                user.id,
                c.id,
                c.action === 'send' ? c.first : undefined,
                c.action === 'retry'
                  ? { id: c.item, attempt: c.attempt }
                  : undefined,
              );
    return Response.json(
      { success: true, data },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (e) {
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      return Response.json(
        {
          error: 'INVALID_INPUT',
          field: e instanceof z.ZodError ? e.issues[0].path.join('.') : '',
        },
        { status: 400 },
      );
    if (e instanceof CampaignError)
      return Response.json({ error: e.message }, { status: 409 });
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      ['P2002', 'P2034', 'P2025'].includes(e.code)
    )
      return Response.json({ error: 'RELOAD' }, { status: 409 });
    if (
      e instanceof Error &&
      'status' in e &&
      (e.status === 401 || e.status === 403)
    )
      return Response.json({ error: 'FORBIDDEN' }, { status: e.status });
    return Response.json({ error: 'CHECK_LOG_BEFORE_RETRY' }, { status: 503 });
  }
}
export const POST = tracked(handle);
export const GET = handle;
export const PUT = tracked(handle);
