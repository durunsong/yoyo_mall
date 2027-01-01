import { preferenceKeys } from '@/lib/shopping-preferences';
import { localizeCatalog, shoppingLanguage } from '@/lib/server/localize-catalog';
import { checkoutPaused, missingCheckoutSchema } from '@/lib/server/checkout-availability';
import { deadline } from '@/lib/payments/cancellation';
import { historicalItem } from '@/lib/server/order-item';
import { holdCoupon } from '@/lib/payments/coupon-holds';
import { createHash } from 'node:crypto';
import { acceptsReviews } from '@/lib/server/reviews';
import { quoteAccepted, scheduleShopping } from '@/lib/server/funnel';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma, type Order } from '@prisma/client';
import { confirmShipping, resolveShipping, InvalidShipping, orderShipping } from '@/lib/server/order-shipping';
import { shippingSchema } from '@/lib/shipping-address';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { reserveLine, StockUnavailable } from '@/lib/payments/reservations';
import { CouponError } from '@/lib/coupon';
import { checkCart, priceBasket, PricingError, quoteLines, reviewQuote } from '@/lib/server/checkout-quote';

// 订单查询参数验证
const orderQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().max(21474836).min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  status: z
    .enum([
      'PENDING',
      'CONFIRMED',
      'PROCESSING',
      'SHIPPED',
      'DELIVERED',
      'CANCELLED',
      'REFUNDED',
    ])
    .optional()
    .nullable(),
  sortBy: z
    .enum(['createdAt', 'totalAmount', 'status'])
    .optional()
    .default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
});

// 创建订单验证
const createOrderSchema = z.object({
  items: quoteLines,
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
  quoteId: z.string().uuid().optional(),
  shippingAddressId: z.string().min(1).optional(),
  shippingAddress: shippingSchema,
  setDefault: z.boolean().optional(),
  billingAddressId: z.string().optional(),
  paymentMethod: z.enum([
    'CREDIT_CARD',
    'PAYPAL',
    'BANK_TRANSFER',
    'APPLE_PAY',
    'GOOGLE_PAY',
  ]),
  notes: z.string().max(500).optional(),
  couponCode: z.string().optional(),
});

// 生成订单号
function generateOrderNumber(): string {
  const timestamp = Date.now().toString().slice(-8);
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `ORD-${timestamp}-${random}`;
}

// 获取订单列表
export async function GET(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED', message: '请先登录' },
        { status: 401 },
      );
    }

    const { searchParams } = new URL(request.url);
    const query = orderQuerySchema.parse({
      search: searchParams.get('search') || undefined,
      page: searchParams.get('page') || undefined,
      limit: searchParams.get('limit') || undefined,
      status: searchParams.get('status') || undefined,
      sortBy: searchParams.get('sortBy') || undefined,
      sortOrder: searchParams.get('sortOrder') || undefined,
    });

    // 构建查询条件
    const scope: Prisma.OrderWhereInput = { userId: session.user.id };
    if (query.search) {
      const contains = query.search.replace(/[\\%_]/g, '\\$&');
      const text = { contains, mode: 'insensitive' as const };
      // Prisma 5 cannot apply case-insensitive matching to a JSON path.
      const snapshots = await prisma.$queryRaw<{ id: string; legacy: string | null }[]>`
        SELECT DISTINCT o.id, CASE WHEN jsonb_typeof(i."productSnapshot") = 'string'
          THEN i."productSnapshot"#>>'{}' END AS legacy
        FROM orders o JOIN order_items i ON i."orderId" = o.id
        WHERE o."userId" = ${session.user.id}
          AND (strpos(lower(i."productSnapshot"->>'name'), lower(${query.search})) > 0
            OR (jsonb_typeof(i."productSnapshot") = 'string'
              AND strpos(lower(i."productSnapshot"#>>'{}'), lower(${query.search})) > 0))`;
      const term = query.search.toLowerCase();
      const matching = snapshots.filter(row => row.legacy === null || historicalItem({
        productSnapshot: row.legacy, product: null,
      }).displayName?.toLowerCase().includes(term));
      scope.OR = [
        { orderNumber: text },
        { items: { some: { product: { name: text } } } },
        { id: { in: matching.map(row => row.id) } },
      ];
    }
    const where: Prisma.OrderWhereInput = { ...scope, status: query.status ?? undefined };

    // 分页计算
    const skip = (query.page - 1) * query.limit;

    // 执行查询
    const [orders, total, statusGroups] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          items: {
            include: {
              product: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  status: true,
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
          payments: {
            select: {
              id: true,
              paymentMethod: true,
              amount: true,
              status: true,
              createdAt: true,
            },
          },
          shipments: {
            select: {
              id: true,
              trackingNumber: true,
              carrier: true,
              status: true,
              shippedAt: true,
              deliveredAt: true,
            },
          },
        },
        orderBy: [{ [query.sortBy]: query.sortOrder }, { id: 'asc' }],
        skip,
        take: query.limit,
      }),
      prisma.order.count({ where }),
      prisma.order.groupBy({
        by: ['status'],
        where: scope,
        _count: {
          status: true,
        },
      }),
    ]);

    // 统计不同状态的订单数量，方便前端展示标签计数
    const statusCounts = statusGroups.reduce<Record<string, number>>(
      (acc, item) => {
        acc[item.status] = item._count.status;
        return acc;
      },
      {},
    );

    // 分页信息
    const pagination = {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
      hasNext: query.page < Math.ceil(total / query.limit),
      hasPrev: query.page > 1,
    };

    const enabled = orders.some(order => order.status === 'DELIVERED') && await acceptsReviews().catch(() => false);
    return NextResponse.json({
      success: true,
      data: orders.map(order => ({
        ...orderShipping(order),
        items: order.items.map(item => ({
          ...historicalItem(item),
          reviewHref: enabled && order.status === 'DELIVERED' && item.product?.status === 'PUBLISHED'
            ? `/products/${encodeURIComponent(item.product.id)}?tab=reviews#reviews` : null,
        })),
      })),
      pagination,
      filters: {
        status: query.status,
      },
      counts: {
        all: Object.values(statusCounts).reduce((sum, count) => sum + count, 0),
        ...statusCounts,
      },
    });
  } catch (error) {
    console.error('获取订单列表失败:', error);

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

    return NextResponse.json(
      { success: false, error: 'INTERNAL_ERROR', message: '服务器内部错误' },
      { status: 500 },
    );
  }
}

function orderResponse(order: Order, replayed = false) {
  return NextResponse.json(
    {
      success: true,
      message: '订单创建成功',
      data: {
        id: order.id,
        orderNumber: order.orderNumber,
        currency: order.currency,
        totalAmount: order.totalAmount,
        status: order.status,
        createdAt: order.createdAt,
        subtotal: order.subtotal,
        taxAmount: order.taxAmount,
        dutyAmount: order.dutyAmount,
        shippingAmount: order.shippingAmount,
        insuranceAmount: order.insuranceAmount,
        discountAmount: order.discountAmount,
      },
    },
    { status: replayed ? 200 : 201 },
  );
}

// Hash the parsed schema, not arbitrary request JSON. Cart order is not an input to pricing.
function checkoutDigest(input: z.infer<typeof createOrderSchema>) {
  const { items, setDefault, couponCode, ...rest } = input;
  return createHash('sha256')
    .update(
      JSON.stringify({
        ...rest,
        setDefault: setDefault ?? false,
        couponCode: couponCode?.trim().toUpperCase() || undefined,
        items: items.map(item => JSON.stringify(item)).sort(),
      }),
    )
    .digest('hex');
}

// 创建订单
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
    const data = createOrderSchema.parse(body);

    const userId = session.user.id;
    const checkoutAttemptId = data.quoteId;
    const digest = checkoutDigest(data);
    const accepted = (order: Order, replayed = false) => {
      const visit = request.cookies?.get('shopping_visit')?.value;
      const attempt = request.headers?.get('x-shopping-attempt');
      if (visit && attempt) scheduleShopping(() => quoteAccepted(visit, attempt, order.id, order.currency, order.marketId));
      return orderResponse(order, replayed);
    };
    const replay = async () => {
      if (!checkoutAttemptId) return null;
      const order = await prisma.order.findUnique({
        where: { userId_checkoutAttemptId: { userId, checkoutAttemptId } },
      });
      if (!order) return null;
      return order.checkoutDigest === digest ? accepted(order, true)
        : NextResponse.json({ success: false, error: 'ATTEMPT_CHANGED' }, { status: 409 });
    };
    const previous = await replay();
    if (previous) return previous;
    if (process.env.PAUSE_CHECKOUT_ATTEMPTS === '1') {
      return checkoutPaused();
    }
    const language = await shoppingLanguage(
      request.cookies?.get(preferenceKeys(userId).locale)?.value ?? request.cookies?.get('locale')?.value,
      request.headers?.get('accept-language'),
    );
    const result = await prisma.$transaction(
      async tx => {
        if (checkoutAttemptId) {
          const winner = await tx.order.findUnique({ where: { userId_checkoutAttemptId: { userId, checkoutAttemptId } } });
          if (winner) return { replay: true as const };
        }
        const { market } = await resolveShipping(tx, userId, data);
        if (data.billingAddressId && !(await tx.address.findFirst({ where: { userId, id: data.billingAddressId } }))) {
          throw new PricingError('BILLING_ADDRESS_NOT_FOUND');
        }
        const sourceCart = await checkCart(tx, userId, data.items);
        const basket = await priceBasket(tx, market, data.items, data.couponCode, data.currency,data.shippingAddress.postalCode);
        const quote = await reviewQuote(tx, userId, data, market, basket);
        if (quote) return { quote };
        // Pricing, restrictions and quote identity must depend on facts, not translations.
        await localizeCatalog('product', basket.lines.map(line => line.productSnapshot), tx, language);
        const confirmed = await confirmShipping(tx, userId, data);
        const { currency, subtotal, tax: taxAmount, shipping: shippingAmount, discount: discountAmount,
          total: totalAmount, duty: dutyAmount, insurance: insuranceAmount } = basket.totals;
        // 创建订单
        const newOrder = await tx.order.create({
          data: {
            transactionLocale: language.target,
            cancelAfter: deadline(),
            checkoutAttemptId, checkoutDigest: digest,
            orderNumber: generateOrderNumber(),
            userId: session.user.id,
            status: 'PENDING',
            currency,
            subtotal,
            taxAmount,
            shippingAmount,
            discountAmount,
            totalAmount,
            declaredValue: subtotal,
            dutyAmount,
            importTaxAmount: taxAmount,
            insuranceAmount,
            couponCode: basket.coupon?.code,
            ...confirmed,
            billingAddressId: data.billingAddressId,
            notes: data.notes,
            marketId: market.id,
            shippingZoneId: basket.zone.id,
            laneSnapshot:basket.totals.lane,
            policySnapshot: basket.totals.policy,
          },
        });

        if (basket.coupon) await holdCoupon(tx, newOrder.id, basket.coupon.id);
        const lines: Prisma.OrderItemCreateManyInput[] = [];
        for (const item of basket.lines) {
          const reservation = await reserveLine(tx, item);
          lines.push({
            orderId: newOrder.id,
            sourceCartItemId: sourceCart.find(row => row.productId === item.productId && row.variantId === (item.variantId ?? null))?.id,
            productId: item.productId,
            variantId: item.variantId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalPrice: item.totalPrice,
            productSnapshot: item.productSnapshot,
            ...reservation,
          });
        }
        await tx.orderItem.createMany({ data: lines });

        return { order: newOrder };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    ).catch(error => {
      if (checkoutAttemptId && error instanceof Prisma.PrismaClientKnownRequestError &&
          ['P2034', 'P2002'].includes(error.code)) return { replay: true as const };
      throw error;
    });
    if ('replay' in result) return (await replay()) ?? NextResponse.json(
      { success: false, error: 'TRANSACTION_CONFLICT' }, { status: 409 },
    );
    if (result.quote) {
      return NextResponse.json({ success: false, error: data.quoteId ? 'QUOTE_CHANGED' : 'QUOTE_REQUIRED', quote: result.quote }, { status: 409 });
    }
    return accepted(result.order);
  } catch (error) {
    if (missingCheckoutSchema(error)) return checkoutPaused();
    if (error instanceof CouponError || error instanceof PricingError) {
      const code = error instanceof CouponError ? error.code : error.message;
      return NextResponse.json({ success: false, error: code }, { status: ['CART_CHANGED', 'COUPON_PAUSED', 'COUPON_LIMIT_REACHED'].includes(code) ? 409 : 400 });
    }
    if (error instanceof InvalidShipping) {
      return NextResponse.json({ success: false, error: error.message, field: error.field,reason:error.reason }, { status: 400 });
    }
    if (error instanceof z.ZodError && error.issues[0]?.path[0] === 'shippingAddress') {
      return NextResponse.json({ success: false, error: 'INVALID_SHIPPING', field: error.issues[0].path[1] }, { status: 400 });
    }
    console.error('创建订单失败:', error instanceof Error ? error.name : 'UnknownError');

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2034'
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'TRANSACTION_CONFLICT',
          message: '库存或优惠券状态刚刚发生变化，请刷新后重试',
        },
        { status: 409 },
      );
    }

    if (error instanceof StockUnavailable) {
      return NextResponse.json(
        {
          success: false,
          error: error.code,
          message: '商品或库存刚刚发生变化，请刷新后重试',
        },
        { status: 409 },
      );
    }

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          success: false,
          error: 'VALIDATION_ERROR',
          message: '请求数据无效',
          details: error.issues,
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
