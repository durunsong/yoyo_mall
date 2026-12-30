import { audit } from '@/lib/server/admin-audit';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { recordMessage, sendMessage, deliverMessage } from './order-messages';
import { shippingSchema } from '@/lib/shipping-address';
import { toStripeMinorUnits } from '@/lib/payments/stripe-transition';
import { cancelResponse } from './cancel-order';
import { orderShipping } from './order-shipping';

const value = z.string().trim().min(1).max(120);
const operation = {
  operationId: z.string().uuid(),
  reason: z.string().trim().min(1).max(500),
};
const actions = z.discriminatedUnion('action', [
  z.object({ action: z.literal('PREPARE'), ...operation }).strict(),
  z
    .object({
      action: z.literal('SHIP'),
      ...operation,
      carrier: value,
      trackingNumber: value,
    })
    .strict(),
  z
    .object({
      action: z.literal('PROGRESS'),
      ...operation,
      shipmentId: value,
      stage: z.enum(['IN_TRANSIT', 'DELAYED', 'DELIVERED']),
      occurredAt: z.string().datetime(),
    })
    .strict(),
  z.object({ action: z.literal('DELIVER'), ...operation }).strict(),
  z.object({ action: z.literal('RETRY_MAIL'), messageId: value }).strict(),
  z.object({ action: z.literal('NOTIFY'), shipmentId: value }).strict(),
]);
class Conflict extends Error {}
async function notify(orderId: string, id: string, operator?: string) {
  const key = `shipped:${id}`;
  const claimed = await prisma.$transaction(async tx => {
    const result = await tx.shipment.updateMany({
      where: { id, orderId, notification: { in: ['FAILED', 'PENDING'] } },
      data: { notification: 'SENDING' },
    });
    if (!result.count) return false;
    if (operator) await audit(tx, operator, 'shipment.retry', orderId, id);
    // Only an explicit retry may create the missing message for an old shipment.
    if (!(await tx.userNotification.findUnique({ where: { id: key } }))) {
      const shipment = await tx.shipment.findUniqueOrThrow({ where: { id } });
      await recordMessage(tx, orderId, {
        kind: 'shipped',
        id,
        carrier: shipment.carrier ?? '',
        tracking: shipment.trackingNumber ?? '',
      });
    }
    return true;
  });
  if (!claimed) {
    const row = await prisma.shipment.findFirst({ where: { id, orderId } });
    if (!row?.notification) throw new Conflict();
    return row.notification;
  }
  const notification = await sendMessage(key);
  await prisma.shipment.update({
    where: { id },
    data: {
      notification,
      notifiedAt: notification === 'SENT' ? new Date() : null,
    },
  });
  return notification;
}
async function perform(
  orderId: string,
  operator: string,
  input: z.infer<typeof actions>,
) {
  if (input.action === 'RETRY_MAIL') {
    const notification = await deliverMessage(
      orderId,
      input.messageId,
      true,
      operator,
    );
    if (!notification) throw new Conflict();
    return { notification };
  }
  if (input.action === 'NOTIFY')
    return { notification: await notify(orderId, input.shipmentId, operator) };
  const { action, operationId, reason } = input;
  const data = await prisma.$transaction(async tx => {
    // Serialize fulfillment against a refund before locking the order (same lock order as the ledger).
    await tx.$queryRaw`SELECT id FROM payments WHERE "orderId"=${orderId} ORDER BY id FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM orders WHERE id=${orderId} FOR UPDATE`;
    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: {
        payments: { include: { refunds: true } },
        shipments: { include: { events: { orderBy: { occurredAt: 'desc' } } } },
      },
    });
    const previous = await tx.orderAction.findUnique({
      where: { id: operationId },
      include: { event: true },
    });
    const shipment = order.shipments[0];
    if (previous) {
      if (
        previous.orderId !== orderId ||
        previous.action !== action ||
        previous.reason !== reason ||
        previous.operator !== operator ||
        (input.action === 'PROGRESS' &&
          (previous.event?.shipmentId !== input.shipmentId ||
            previous.event.stage !== input.stage ||
            previous.event.occurredAt.getTime() !==
              Date.parse(input.occurredAt))) ||
        (input.action === 'SHIP' &&
          (shipment?.carrier !== input.carrier ||
            shipment.trackingNumber !== input.trackingNumber))
      )
        throw new Conflict();
      return { status: order.status, replay: true };
    }
    const payment = order.payments[0];
    if (
      order.payments.length !== 1 ||
      payment.status !== 'COMPLETED' ||
      payment.currency !== order.currency ||
      !payment.amount.equals(order.totalAmount) ||
      Number(payment.receivedMinor) !==
        toStripeMinorUnits(Number(order.totalAmount), order.currency) ||
      payment.refunds.some(r => r.state === 'PENDING') ||
      !shippingSchema.safeParse(order.shippingAddressSnapshot).success
    )
      throw new Conflict();
    const lane = z
      .object({ carrierCodes: z.array(z.string()) })
      .safeParse(order.laneSnapshot);
    const allowed = lane.success ? lane.data.carrierCodes : [];
    if (input.action === 'PROGRESS') {
      if (
        order.shipments.length !== 1 ||
        !shipment?.shippedAt ||
        !shipment.trackingNumber ||
        shipment.id !== input.shipmentId ||
        !['SHIPPED', 'DELIVERED'].includes(order.status) ||
        !['SHIPPED', 'IN_TRANSIT', 'DELIVERED'].includes(shipment.status)
      )
        throw new Conflict();
      const occurredAt = new Date(input.occurredAt);
      if (occurredAt < shipment.shippedAt || occurredAt.getTime() > Date.now())
        throw new Conflict();
      if (
        shipment.events.some(
          e =>
            e.stage === input.stage &&
            e.occurredAt.getTime() === occurredAt.getTime(),
        )
      )
        return { status: order.status, replay: true };
      const latest = shipment.events.find(e => e.applied);
      const delivered = input.stage === 'DELIVERED';
      const applied =
        order.status === 'SHIPPED' &&
        shipment.status !== 'DELIVERED' &&
        (!latest || occurredAt > latest.occurredAt);
      const status = applied && delivered ? 'DELIVERED' : order.status;
      await audit(tx, operator, 'shipment.progress', orderId, operationId);
      await tx.orderAction.create({
        data: {
          id: operationId,
          operator,
          action,
          orderId,
          reason,
          result: status,
          event: {
            create: {
              shipmentId: shipment.id,
              stage: input.stage,
              source: 'MANUAL',
              occurredAt,
              applied,
            },
          },
        },
      });
      if (!applied) return { status, replay: false, late: true };
      await tx.shipment.update({
        where: { id: shipment.id },
        data: delivered
          ? { status: 'DELIVERED', deliveredAt: occurredAt }
          : { status: 'IN_TRANSIT' },
      });
      if (delivered)
        await tx.order.update({ where: { id: orderId }, data: { status } });
      const messageId = await recordMessage(tx, orderId, {
        kind: 'progress',
        id: operationId,
        stage: input.stage,
        tracking: shipment.trackingNumber,
        time: occurredAt.toISOString(),
      });
      return { status, replay: false, messageId };
    }
    let shipmentId: string | undefined;
    if (action === 'PREPARE') {
      if (order.status !== 'CONFIRMED' || shipment) throw new Conflict();
    } else if (input.action === 'SHIP') {
      if (
        allowed.length &&
        (!allowed.includes(input.carrier) ||
          !/^[A-Za-z0-9-]+$/.test(input.trackingNumber))
      )
        throw new Conflict();
      if (shipment || !['CONFIRMED', 'PROCESSING'].includes(order.status))
        throw new Conflict();
      shipmentId = (
        await tx.shipment.create({
          data: {
            orderId,
            operationId,
            carrier: input.carrier,
            trackingNumber: input.trackingNumber,
            shippedAt: new Date(),
            status: 'SHIPPED',
            notification: 'PENDING',
          },
        })
      ).id;
    } else {
      if (
        allowed.length ||
        shipment?.events.length ||
        order.status !== 'SHIPPED' ||
        order.shipments.length !== 1 ||
        !shipment.trackingNumber ||
        !['SHIPPED', 'IN_TRANSIT'].includes(shipment.status)
      )
        throw new Conflict();
      await tx.shipment.update({
        where: { id: shipment.id },
        data: { status: 'DELIVERED', deliveredAt: new Date() },
      });
    }
    const status = (
      { PREPARE: 'PROCESSING', SHIP: 'SHIPPED', DELIVER: 'DELIVERED' } as const
    )[input.action];
    await audit(tx, operator, 'order', orderId, operationId);
    await tx.orderAction.create({
      data: {
        id: operationId,
        orderId,
        operator,
        action,
        reason,
        result: status,
      },
    });
    await tx.order.update({ where: { id: orderId }, data: { status } });
    if (shipmentId && input.action === 'SHIP')
      await recordMessage(tx, orderId, {
        kind: 'shipped',
        id: shipmentId,
        carrier: input.carrier,
        tracking: input.trackingNumber,
      });
    return { status, shipmentId, replay: false };
  });
  // A failed notification cannot undo the shipment. Only an explicit retry may resend.
  if (data.messageId)
    return {
      ...data,
      notification: await deliverMessage(orderId, data.messageId).catch(
        () => 'CHECK',
      ),
    };
  if (data.shipmentId)
    return {
      ...data,
      notification: await notify(orderId, data.shipmentId).catch(() => 'CHECK'),
    };
  return data;
}
export async function updateOrder(
  orderId: string,
  operator: string,
  body: unknown,
  admin: boolean,
) {
  try {
    if (!body || typeof body !== 'object') throw new Conflict();
    if ('status' in body) {
      if (body.status !== 'CANCELLED' || 'action' in body) throw new Conflict();
      return await cancelResponse(orderId, operator);
    }
    if ('action' in body) {
      if (!admin) throw new Conflict();
      const result = await perform(orderId, operator, actions.parse(body));
      return NextResponse.json({ success: true, data: result });
    }
    const { notes } = z
      .object({ notes: z.string().max(500) })
      .strict()
      .parse(body);
    const saved = await prisma.$transaction(async tx => {
      const changed = await tx.order.update({
        where: { id: orderId },
        data: { notes },
        include: { shippingAddress: true },
      });
      await audit(
        tx,
        operator,
        'order.notes',
        orderId,
        changed.updatedAt.toISOString(),
      );
      return changed;
    });
    return NextResponse.json({ success: true, data: orderShipping(saved) });
  } catch (error) {
    if (error instanceof z.ZodError)
      return NextResponse.json(
        { success: false, error: 'INVALID_ACTION' },
        { status: 400 },
      );
    if (error instanceof Conflict)
      return NextResponse.json(
        {
          success: false,
          error: 'ORDER_ACTION_CONFLICT',
          message: '请核对付款、地址和当前订单状态，使用专用操作。',
        },
        { status: 409 },
      );
    throw error;
  }
}
