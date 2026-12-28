import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { initializeStripe, InitializationError } from '@/lib/payments/initialize-stripe';
import { isCheckoutAmount } from '@/lib/payments/stripe-transition';

// 创建支付意图验证
const createPaymentIntentSchema = z.object({
  orderId: z.string().min(1, '订单ID不能为空'),
  resume: z.boolean().optional(),
  returnUrl: z.string().url('返回URL格式不正确').optional(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED', message: '请先登录' },
        { status: 401 },
      );
    }

    const body = await request.json();
    const { orderId, resume } = createPaymentIntentSchema.parse(body);

    // 获取订单详情
    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        userId: session.user.id,
      },
      include: {
        user: {
          select: { id: true, email: true, name: true },
        },
        items: {
          include: {
            product: {
              select: { name: true, images: true },
            },
          },
        },
      },
    });

    if (!order) {
      return NextResponse.json(
        { success: false, error: 'ORDER_NOT_FOUND', message: '订单不存在' },
        { status: 404 },
      );
    }

    // 检查订单状态
    if (order.status !== 'PENDING') {
      return NextResponse.json(
        {
          success: false,
          error: 'INVALID_ORDER_STATUS',
          message: `订单状态为 ${order.status}，无法支付`,
        },
        { status: 400 },
      );
    }

    const amount = Number(order.totalAmount);
    if (!isCheckoutAmount(amount, order.currency) || amount <= 0) {
      return NextResponse.json(
        { success: false, error: 'INVALID_AMOUNT', message: '订单币种或金额无效' },
        { status: 400 },
      );
    }
    if (resume) {
      const marked = await prisma.order.updateMany({ where: { id: orderId, userId: session.user.id, status: 'PENDING' }, data: { resumedPayment: true } });
      if (!marked.count) return NextResponse.json({ success: false, error: 'INVALID_ORDER_STATUS' }, { status: 409 });
    }
    const payment = await initializeStripe(order);
    return NextResponse.json({
      success: true,
      message: '支付意图已就绪',
      data: {
        ...payment,
        amount,
        currency: order.currency,
        order: {
          id: order.id,
          orderNumber: order.orderNumber,
          itemCount: order.items.length,
          items: order.items.map(item => ({
            name: item.product?.name ?? '未知商品',
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalPrice: item.totalPrice,
          })),
        },
      },
    });
  } catch (error) {
    if (error instanceof InitializationError) return NextResponse.json(
      { success: false, error: error.code }, { status: error.status },
    );
    console.error('创建支付意图失败:', error instanceof Error ? error.name : 'unknown');

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          success: false,
          error: 'VALIDATION_ERROR',
          message: '请求数据无效',
          details: error.errors,
        },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, error: 'INTERNAL_ERROR', message: '服务器内部错误' },
      { status: 500 },
    );
  }
}
