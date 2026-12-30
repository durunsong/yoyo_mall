import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { mergeNotificationReadStates } from '@/lib/notifications/read-state';

/**
 * 获取管理员通知列表
 * GET /api/admin/notifications
 * 
 * 功能:
 * - 获取最近的系统通知
 * - 新订单提醒
 * - 库存预警
 * - 用户反馈
 */
export async function GET(_request: NextRequest) {
  try {
    // 验证管理员权限
    const session = await auth();
    if (!session?.user || (session.user.role !== 'ADMIN' && session.user.role !== 'SUPER_ADMIN')) {
      return NextResponse.json(
        { success: false, error: '无权限访问' },
        { status: 403 },
      );
    }

    // 获取最近24小时的新订单
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentOrders = await prisma.order.findMany({
      where: {
        createdAt: {
          gte: oneDayAgo,
        },
        status: 'PENDING',
      },
      select: {
        id: true,
        orderNumber: true,
        totalAmount: true,
        createdAt: true,
        user: {
          select: {
            name: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 10,
    });

    // One stable notification per inventory row and threshold crossing. Existing low stocks start at cycle zero.
    const lowStockProducts = await prisma.$queryRaw<{
      id: string; stockId: string; sku: string; name: string; available: number;
      reservedQuantity: number; lowStockThreshold: number; stockCycle: number; since: Date;
    }[]>`
      SELECT p.id, i.id AS "stockId", COALESCE(v.sku,p.sku) AS sku, p.name,
             i.quantity-i."reservedQuantity" AS available, i."reservedQuantity", i."lowStockThreshold",
             i."stockCycle", COALESCE(i."lowStockSince",i."createdAt") AS since
      FROM inventory i LEFT JOIN product_variants v ON v.id=i."variantId"
      JOIN products p ON p.id=COALESCE(v."productId",i."productId")
      WHERE p.status='PUBLISHED' AND p."trackInventory" AND i.quantity-i."reservedQuantity"<=i."lowStockThreshold"
        AND (p."saleFrom" IS NULL OR p."saleFrom"<=CURRENT_TIMESTAMP)
        AND (p."saleUntil" IS NULL OR p."saleUntil">CURRENT_TIMESTAMP)
        AND (v."isActive" OR (i."variantId" IS NULL AND NOT EXISTS(SELECT 1 FROM product_variants x WHERE x."productId"=p.id)))
      ORDER BY since DESC, i.id LIMIT 20`;

    // 获取最近的用户注册
    const recentUsers = await prisma.user.findMany({
      where: {
        createdAt: {
          gte: oneDayAgo,
        },
      },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 5,
    });

    // 构建通知列表
    const notifications = [
      // 新订单通知
      ...recentOrders.map((order) => ({
        id: `admin-order-${session.user.id}-${order.id}`,
        type: 'order' as const,
        category: 'ORDER_PLACED' as const,
        title: '新订单',
        message: `${order.user.name || order.user.email} 下单 ${order.orderNumber},金额 $${Number(order.totalAmount).toFixed(2)}`,
        url: `/admin/orders?id=${order.id}`,
        read: false,
        createdAt: order.createdAt.toISOString(),
      })),

      // 库存预警通知
      ...lowStockProducts.map((product) => ({
        id: `admin-stock-${session.user.id}-${product.stockId}-${product.stockCycle}`,
        type: 'product' as const,
        category: 'PRODUCT_RESTOCKED' as const,
        title: '库存预警',
        message: `${product.name} · ${product.sku} 可售 ${product.available}，预留 ${product.reservedQuantity}，阈值 ${product.lowStockThreshold}`,
        url: `/admin/products?id=${product.id}`,
        read: false,
        createdAt: product.since.toISOString(),
      })),

      // 新用户注册通知
      ...recentUsers.map((user) => ({
        id: `admin-user-${session.user.id}-${user.id}`,
        type: 'user' as const,
        category: 'ACCOUNT_WELCOME' as const,
        title: '新用户注册',
        message: `${user.name || user.email} 注册了账号`,
        url: `/admin/users?id=${user.id}`,
        read: false,
        createdAt: user.createdAt.toISOString(),
      })),
    ];

    await Promise.all(
      notifications.map((notification) =>
        prisma.userNotification.upsert({
          where: { id: notification.id },
          create: {
            id: notification.id,
            userId: session.user.id,
            type: notification.type === 'order' ? 'ORDER' : notification.type === 'product' ? 'PRODUCT' : 'SYSTEM',
            category: notification.category,
            title: notification.title,
            message: notification.message,
            link: notification.url,
            read: notification.read,
          },
          update: {
            title: notification.title,
            message: notification.message,
            link: notification.url,
            category: notification.category,
          },
        }),
      ),
    );

    const savedStates = await prisma.userNotification.findMany({
      where: {
        userId: session.user.id,
        id: { in: notifications.map((notification) => notification.id) },
      },
      select: { id: true, read: true, metadata: true },
    });

    const activeNotifications = mergeNotificationReadStates(
      notifications,
      new Map(
        savedStates.map((state) => [
          state.id,
          {
            read: state.read,
            dismissed: Boolean(
              state.metadata &&
                typeof state.metadata === 'object' &&
                !Array.isArray(state.metadata) &&
                (state.metadata as { dismissed?: unknown }).dismissed === true,
            ),
          },
        ]),
      ),
    );

    // 按时间排序
    activeNotifications.sort((a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    return NextResponse.json({
      success: true,
      notifications: activeNotifications.slice(0, 20), // 最多返回20条
      total: activeNotifications.length,
    });
  } catch (error) {
    console.error('获取通知失败:', error);
    const errorMessage = error instanceof Error ? error.message : '获取通知失败';
    return NextResponse.json(
      { 
        success: false, 
        error: '获取通知失败',
        details: errorMessage,
      },
      { status: 500 },
    );
  }
}
