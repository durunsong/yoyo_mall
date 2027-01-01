import { orderReturns } from '@/lib/server/order-returns';
import { tracked } from '@/lib/server/audit-route';
import { historicalItem } from '@/lib/server/order-item';
import { updateOrder } from '@/lib/server/fulfillment';
import { refundSummary } from '@/lib/payments/refund-ledger';
import { orderShipping } from '@/lib/server/order-shipping';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

type RouteParams = { params: Promise<{ id: string }> };

async function ensureAdmin() {
  const session = await auth();
  if (
    !session?.user?.id ||
    !['ADMIN', 'SUPER_ADMIN'].includes(session.user.role ?? '')
  ) {
    return null;
  }
  return session;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const session = await ensureAdmin();
    if (!session) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED', message: '需要管理员权限' },
        { status: 403 },
      );
    }

    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                slug: true,
                images: {
                  select: { url: true, alt: true },
                  take: 1,
                  orderBy: { sortOrder: 'asc' },
                },
              },
            },
            variant: {
              select: {
                id: true,
                name: true,
                sku: true,
                attributes: true,
              },
            },
          },
        },
        shippingAddress: true,
        billingAddress: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        payments: {
          select: {
            id: true,
            paymentMethod: true,
            paidAt: true,
            metadata: true,
            receivedMinor: true,
            refunds: { orderBy: { createdAt: 'asc' } },
            provider: true,
            providerTransactionId: true,
            amount: true,
            currency: true,
            status: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
        actions: { orderBy: { createdAt: 'desc' } },
        shipments: {
          select: {
            id: true,
            notification: true,
            events: { where: {}, select: { stage: true, occurredAt: true, source: true, applied: true }, orderBy: { occurredAt: 'desc' } },
            trackingNumber: true,
            carrier: true,
            method: true,
            status: true,
            shippedAt: true,
            deliveredAt: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!order) {
      return NextResponse.json(
        { success: false, error: 'ORDER_NOT_FOUND', message: '订单不存在' },
        { status: 404 },
      );
    }

    const formattedOrder = {
      ...orderShipping(order),
      returns: await orderReturns(id,true),
      mail: await prisma.userNotification.findMany({
        where: {
          userId: order.userId,
          link: `/account/orders/${id}`,
          emailState: { not: null },
        },
        select: { id: true, title: true, message: true, emailState: true },
        orderBy: { createdAt: 'asc' },
      }),
      payments: order.payments.map(payment => {
        const { metadata, refunds, receivedMinor, ...publicFields } = payment;
        return {
          ...publicFields,
          refund: refundSummary({
            ...publicFields,
            metadata,
            refunds,
            receivedMinor,
          }),
        };
      }),
      subtotal: Number(order.subtotal),
      taxAmount: Number(order.taxAmount),
      shippingAmount: Number(order.shippingAmount),
      discountAmount: Number(order.discountAmount),
      totalAmount: Number(order.totalAmount),
      items: order.items.map(historicalItem),
    };

    return NextResponse.json({
      success: true,
      data: formattedOrder,
    });
  } catch (error) {
    console.error('管理员获取订单详情失败:', error);
    return NextResponse.json(
      { success: false, error: 'INTERNAL_ERROR', message: '服务器内部错误' },
      { status: 500 },
    );
  }
}

async function handlePUT(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const session = await ensureAdmin();
    if (!session) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED', message: '需要管理员权限' },
        { status: 403 },
      );
    }
    return await updateOrder(
      id,
      session.user.id,
      await request.json().catch(() => null),
      true,
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          success: false,
          error: 'VALIDATION_ERROR',
          message: '请求参数无效',
          details: error.issues,
        },
        { status: 400 },
      );
    }

    console.error('管理员更新订单状态失败:', error);
    return NextResponse.json(
      { success: false, error: 'INTERNAL_ERROR', message: '服务器内部错误' },
      { status: 500 },
    );
  }
}
export const PUT = tracked(handlePUT);
