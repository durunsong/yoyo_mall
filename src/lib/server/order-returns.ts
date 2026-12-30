import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { audit } from './admin-audit';
import { recordMessage, deliverMessage } from './order-messages';
const text = z.string().trim().min(1).max(500);
const application = z
  .object({
    id: z.string().uuid(),
    itemId: text,
    quantity: z.number().int().positive(),
    kind: z.enum(['RETURN', 'EXCHANGE']),
    reason: text,
    locale: z.enum(['zh-CN', 'en-US']),
    revision: z.number().int().positive(),
  })
  .strict();
const decision = z
  .object({
    id: z.string().uuid(),
    action: z.enum(['APPROVED', 'REJECTED', 'RECEIVED', 'DISPOSED']),
    note: text,
  })
  .strict();
const conflict = () =>
  Response.json({ error: 'REVIEW_REQUIRED' }, { status: 409 });
const missing = () => Response.json({ error: 'NOT_FOUND' }, { status: 404 });
const invalid = () =>
  Response.json({ error: 'INVALID_INPUT' }, { status: 400 });
// The built-in contact instructions are not authorization for self-service returns.
export async function returnPolicies(
  tx: Prisma.TransactionClient,
  lock = false,
) {
  if (lock)
    await tx.$queryRaw`SELECT revision FROM service_releases WHERE scope='store' AND slug='returns' ORDER BY locale FOR SHARE`;
  const rows = await tx.serviceRelease.findMany({
    where: {
      scope: 'store',
      slug: 'returns',
      publishedVersion: { gt: 0 },
      locale: { in: ['en-US', 'zh-CN'] },
    },
  });
  return rows.flatMap(r =>
    r.publishedVersion &&
    r.publishedVersion <= r.revision &&
    r.source.trim() &&
    r.approved.length === 2 &&
    r.approved.every(v => v.trim())
      ? [{ locale: r.locale, revision: r.publishedVersion, terms: r.approved }]
      : [],
  );
}
export async function orderReturns(orderId: string, admin = false) {
  const rows = await prisma.orderReturn.findMany({
    where: { item: { orderId } },
    include: {
      refunds: {
        select: { id: true, amountMinor: true, currency: true, state: true },
      },
    },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map(({ disposition, ...row }) =>
    admin ? { ...row, disposition } : row,
  );
}
export async function applyReturn(
  orderId: string,
  userId: string,
  raw: unknown,
) {
  const result = application.safeParse(raw);
  if (!result.success) return invalid();
  const input = result.data;
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM orders WHERE id=${orderId} AND "userId"=${userId} FOR UPDATE`;
    const item = await tx.orderItem.findFirst({
      where: { id: input.itemId, orderId, order: { userId } },
      include: { returns: true, order: { select: { status: true } } },
    });
    if (!item) return missing();
    const prior = item.returns.find(r => r.id === input.id);
    if (prior)
      return Object.entries(input).every(
        ([k, v]) => prior[k as keyof typeof prior] === v,
      )
        ? Response.json({ id: prior.id })
        : conflict();
    const used = item.returns
      .filter(r => r.stage !== 'REJECTED')
      .reduce((s, r) => s + r.quantity, 0);
    if (
      item.order.status !== 'DELIVERED' ||
      used + input.quantity > item.quantity
    )
      return conflict();
    const policy = (await returnPolicies(tx, true)).find(
      p => p.locale === input.locale && p.revision === input.revision,
    );
    if (!policy) return conflict();
    const saved = await tx.orderReturn.createMany({
      data: [{ ...input, policy: policy.terms }],
      skipDuplicates: true,
    });
    return saved.count
      ? Response.json({ id: input.id }, { status: 201 })
      : conflict();
  });
}
export async function decideReturn(
  orderId: string,
  operator: string,
  raw: unknown,
) {
  const result = decision.safeParse(raw);
  if (!result.success) return invalid();
  const { id, action, note } = result.data;
  const outcome = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM orders WHERE id=${orderId} FOR UPDATE`;
    const row = await tx.orderReturn.findFirst({
      where: { id, item: { orderId } },
      include: { item: { select: { order: { select: { status: true } } } } },
    });
    if (!row) return missing();
    const expected = {
      APPROVED: 'REQUESTED',
      REJECTED: 'REQUESTED',
      RECEIVED: 'APPROVED',
      DISPOSED: 'RECEIVED',
    }[action];
    const field =
      action === 'RECEIVED'
        ? 'tracking'
        : action === 'DISPOSED'
          ? 'disposition'
          : 'review';
    if (row.stage === action && row[field] === note)
      return Response.json({ id });
    if (row.stage !== expected) return conflict();
    if (
      action === 'APPROVED' &&
      !(await returnPolicies(tx, true)).some(
        p => p.locale === row.locale && p.revision === row.revision,
      )
    )
      return conflict();
    await tx.orderReturn.update({
      where: { id },
      data: { stage: action, [field]: note },
    });
    const ref = `${id}:${action}`;
    await audit(tx, operator, 'return.' + action, id, ref);
    await tx.orderAction.create({
      data: {
        id: ref,
        orderId,
        operator,
        action: 'RETURN_' + action,
        reason: `${id} · ${note}`,
        result: row.item.order.status,
      },
    });
    return recordMessage(tx, orderId, {
      kind: 'aftercare',
      stage: action,
      id: ref,
    });
  });
  if (typeof outcome !== 'string') return outcome;
  const notification = await deliverMessage(orderId, outcome).catch(
    () => 'CHECK',
  );
  return Response.json({ id, notification });
}
