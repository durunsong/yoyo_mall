import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/authz';
import { tracked } from '@/lib/server/audit-route';
import { audit } from '@/lib/server/admin-audit';
import { invalidateShipping } from '@/lib/server/store-service';
import { isCheckoutAmount } from '@/lib/payments/stripe-transition';
const rate = z.string().regex(/^\d(\.\d{1,4})?$/);
const terms = z
  .object({
    taxRate: rate,
    dutyRate: rate,
    insuranceRate: rate,
    dutyThreshold: z.string().regex(/^\d{1,8}(\.\d{1,2})?$/),
    quoteTtlSeconds: z.number().int().min(1).max(86400),
    source: z.string().trim().min(1).max(180),
  })
  .strict();
const ref = {
  id: z.string().min(1),
  policyEdit: z.number().int().nonnegative(),
};
const command = z.discriminatedUnion('action', [
  z.object({ ...ref, action: z.literal('draft'), terms }).strict(),
  z.object({ ...ref, action: z.literal('approve') }).strict(),
]);
const conflict = () =>
  Response.json({ error: '版本冲突，请刷新核对' }, { status: 409 });
function failure(e: unknown) {
  if (e instanceof Error && 'status' in e && typeof e.status === 'number')
    return Response.json({ error: e.message }, { status: e.status });
  if (
    e instanceof Prisma.PrismaClientKnownRequestError &&
    ['P2025', 'P2034'].includes(e.code)
  )
    return conflict();
  return Response.json({ error: '读取或保存失败' }, { status: 503 });
}
export async function GET() {
  try {
    await requireAdmin();
    const markets = await prisma.marketConfig.findMany({
      select: {
        id: true,
        countryCode: true,
        currency: true,
        policyEdit: true,
        policyRevision: true,
        policyDraft: true,
        policyApproval: true,
        taxRate: true,
        dutyRate: true,
        dutyThreshold: true,
        insuranceRate: true,
        quoteTtlSeconds: true,
      },
      orderBy: { countryCode: 'asc' },
    });
    return Response.json({ markets });
  } catch (e) {
    return failure(e);
  }
}
export const PUT = tracked(async (request: Request) => {
  try {
    const { user } = await requireAdmin();
    const input = command.safeParse(await request.json().catch(() => null));
    if (!input.success)
      return Response.json({ error: '字段不完整或精度无效' }, { status: 400 });
    const { id, policyEdit, action } = input.data;
    const where = { id, policyEdit };
    const draft = input.data.action === 'draft' ? input.data.terms : null;
    return await prisma.$transaction(
      async db => {
        const market = await db.marketConfig.findUnique({ where });
        if (!market) return conflict();
        const parsed = terms.safeParse(draft ?? market.policyDraft);
        if (
          !parsed.success ||
          !isCheckoutAmount(Number(parsed.data.dutyThreshold), market.currency)
        )
          return Response.json(
            { error: '请核对草稿、门槛和币种精度' },
            { status: 400 },
          );
        const { source, ...values } = parsed.data;
        const change = await db.marketChange.create({
          data: {
            operator: user.id,
            marketId: id,
            action: `policy.${action}`,
            details: {
              source,
              ...values,
              currency: market.currency,
              policyEdit: policyEdit + 1,
              revision: market.policyRevision + (draft ? 0 : 1),
            },
          },
        });
        await db.marketConfig.update({
          where,
          data: {
            policyEdit: { increment: 1 },
            ...(draft
              ? { policyDraft: draft, updatedAt: market.updatedAt }
              : {
                  ...values,
                  policyDraft: Prisma.DbNull,
                  policyApproval: change.id,
                  policyRevision: { increment: 1 },
                  salesRevision: { increment: 1 },
                }),
          },
        });
        if (!draft) await invalidateShipping(db);
        await audit(db, user.id, `policy.${action}`, id, change.id);
        return Response.json({ success: true });
      },
      { isolationLevel: 'Serializable' },
    );
  } catch (e) {
    return failure(e);
  }
}, 'services');
