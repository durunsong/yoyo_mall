import { tracked } from '@/lib/server/audit-route';
import { audit } from '@/lib/server/admin-audit';
/**
 * 商品批量操作 API
 * 支持批量更新状态、批量删除等
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { isAdmin } from '@/lib/admin-access';
import { template } from '@/lib/server/catalog-template';
import {
  exportRows,
  transfer,
  verifyDraft,
} from '@/lib/server/catalog-transfer';
import { revalidateProductPages } from '@/lib/server/revalidate';
import { operationFailure } from '@/lib/server/product-operations';

// 批量操作验证schema
const bulkOperationSchema = z.object({
  action: z.enum(['update_status', 'delete', 'update_category']),
  productIds: z.array(z.string()).min(1, '至少选择一个商品'),
  data: z
    .object({
      status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
      categoryId: z.string().optional(),
    })
    .optional(),
});

/**
 * 批量操作商品
 */
async function handlePOST(request: NextRequest) {
  try {
    // 验证管理员权限
    const session = await auth();
    if (!session?.user?.id || !isAdmin(session.user.role)) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED', message: '需要管理员权限' },
        { status: 403 },
      );
    }

    const raw = await request.text();
    if (Buffer.byteLength(raw) > 2_100_000)
      return Response.json({ error: 'LIMIT' }, { status: 413 });
    const body = JSON.parse(raw);
    if (body?.action === 'export') {
      const ids = z
        .array(z.string().min(1))
        .min(1)
        .max(50)
        .parse(body.productIds);
      const file = await exportRows(ids, session.user.id);
      return Response.json(file, {
        headers: { 'Cache-Control': 'private, no-store' },
      });
    }
    if (body?.action === 'preview' || body?.action === 'confirm') {
      const file = template.parse(body.file);
      const results = await transfer(
        file,
        session.user.id,
        body.action === 'confirm',
      );
      if (results.some(r => r.status === 'saved'))
        await revalidateProductPages();
      return Response.json({ results });
    }
    if (session.user.role !== 'ADMIN')
      return Response.json({ error: 'FORBIDDEN' }, { status: 403 });
    const { action, productIds, data } = bulkOperationSchema.parse(body);

    const record = async (
      tx: import('@prisma/client').Prisma.TransactionClient,
    ) => {
      const batch = crypto.randomUUID();
      const products = await tx.product.findMany({
        where: { id: { in: productIds } },
        select: { id: true },
      });
      for (const { id } of products)
        await audit(tx, session.user.id, `bulk.${action}`, id, batch);
    };

    let result;
    let message = '';

    switch (action) {
      case 'update_status':
        if (!data?.status) {
          return NextResponse.json(
            {
              success: false,
              error: 'MISSING_STATUS',
              message: '缺少状态参数',
            },
            { status: 400 },
          );
        }

        result = await prisma.$transaction(
          async tx => {
            await record(tx);
            if (data.status === 'PUBLISHED') {
              for (const id of productIds) await verifyDraft(tx, id);
            }
            return tx.product.updateMany({
              where: { id: { in: productIds } },
              data: { status: data.status },
            });
          },
          { isolationLevel: 'Serializable' },
        );

        message = `成功更新 ${result.count} 个商品状态为 ${data.status}`;
        break;

      case 'update_category':
        if (!data?.categoryId) {
          return NextResponse.json(
            {
              success: false,
              error: 'MISSING_CATEGORY',
              message: '缺少分类ID',
            },
            { status: 400 },
          );
        }

        // 验证分类是否存在
        const category = await prisma.category.findUnique({
          where: { id: data.categoryId },
        });

        if (!category) {
          return NextResponse.json(
            {
              success: false,
              error: 'CATEGORY_NOT_FOUND',
              message: '分类不存在',
            },
            { status: 400 },
          );
        }

        result = await prisma.$transaction(async tx => {
          await record(tx);
          return tx.product.updateMany({
            where: {
              id: { in: productIds },
            },
            data: {
              categoryId: data.categoryId,
            },
          });
        });

        message = `成功将 ${result.count} 个商品移至分类 ${category.name}`;
        break;

      case 'delete':
        // 检查是否有商品存在订单
        const productsWithOrders = await prisma.product.findMany({
          where: {
            id: { in: productIds },
          },
          include: {
            _count: {
              select: { orderItems: true },
            },
          },
        });

        const hasOrders = productsWithOrders.some(p => p._count.orderItems > 0);

        if (hasOrders) {
          const productsWithOrdersNames = productsWithOrders
            .filter(p => p._count.orderItems > 0)
            .map(p => p.name);

          return NextResponse.json(
            {
              success: false,
              error: 'PRODUCTS_HAVE_ORDERS',
              message: `以下商品存在订单记录，无法删除: ${productsWithOrdersNames.join(', ')}`,
            },
            { status: 400 },
          );
        }

        // 批量删除相关数据
        await prisma.$transaction(async tx => {
          await record(tx);
          // 删除库存记录
          await tx.inventory.deleteMany({
            where: { productId: { in: productIds } },
          });
          // 删除商品图片
          await tx.productImage.deleteMany({
            where: { productId: { in: productIds } },
          });
          // 删除商品变体
          await tx.productVariant.deleteMany({
            where: { productId: { in: productIds } },
          });
          // 删除商品评价
          await tx.review.deleteMany({
            where: { productId: { in: productIds } },
          });
          // 删除心愿单项目
          await tx.wishlistItem.deleteMany({
            where: { productId: { in: productIds } },
          });
          // 删除购物车项目
          await tx.cartItem.deleteMany({
            where: { productId: { in: productIds } },
          });
          // 删除商品
          await tx.product.deleteMany({
            where: { id: { in: productIds } },
          });
        });

        message = `成功删除 ${productIds.length} 个商品`;
        result = { count: productIds.length };
        break;

      default:
        return NextResponse.json(
          {
            success: false,
            error: 'INVALID_ACTION',
            message: '无效的操作类型',
          },
          { status: 400 },
        );
    }

    console.log('批量操作成功:', { action, affectedCount: result.count });

    return NextResponse.json({
      success: true,
      message,
      data: {
        action,
        affectedCount: result.count,
      },
    });
  } catch (error) {
    const failure = operationFailure(error);
    if (failure) return failure;
    if (error instanceof SyntaxError)
      return Response.json({ error: 'INVALID_FILE' }, { status: 400 });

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
      {
        success: false,
        error: 'INTERNAL_ERROR',
        message: '服务器内部错误',
      },
      { status: 500 },
    );
  }
}
export const POST = tracked(handlePOST);
