import { blockedInCart } from '@/lib/server/cart-pricing';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { availableUnits, conflict, writeCart } from '@/lib/cart/write';

// 更新购物车项目验证
const updateCartItemSchema = z.object({
  quantity: z.number().int().min(0, '数量不能为负数').max(100, '数量不能超过100'),
});

// 更新购物车项目
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> },
) {
  try {
    const session = await auth();
    
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED', message: '请先登录' },
        { status: 401 },
      );
    }

    const { itemId } = await params;
    const body = await request.json();
    const { quantity } = updateCartItemSchema.parse(body);

    const userId = session.user.id;
    return await writeCart(userId, async tx => {
      // 查找购物车项目
      const cartItem = await tx.cartItem.findFirst({
        where: {
          id: itemId,
          userId,
        },
        include: {
          product: {
            select: {
              status: true, trackInventory: true, allowOutOfStock: true,
              _count: { select: { variants: true } },
              inventory: {
                select: { quantity: true, reservedQuantity: true },
              },
            },
          },
          variant: {
            select: {
              isActive: true, productId: true,
              inventory: {
                select: { quantity: true, reservedQuantity: true },
              },
            },
          },
        },
      });

      if (!cartItem) {
        return NextResponse.json(
          { success: false, error: 'CART_ITEM_NOT_FOUND', message: '购物车项目不存在' },
          { status: 404 },
        );
      }

      const expected = request.headers.get('x-cart-quantity');
      if (expected !== null && Number(expected) !== cartItem.quantity) return conflict();

      // 如果数量为0，删除项目
      if (quantity > cartItem.quantity && await blockedInCart(tx, request, userId, cartItem))
        return NextResponse.json({ error: 'NOT_FOR_SALE' }, { status: 400 });
      if (quantity === 0) {
        await tx.cartItem.delete({
          where: { id: itemId },
        });

        return NextResponse.json({
          success: true,
          message: '已从购物车移除',
        });
      }

      if (cartItem.product.status !== 'PUBLISHED' || (cartItem.variantId
        ? !cartItem.variant?.isActive || cartItem.variant.productId !== cartItem.productId
        : cartItem.product._count.variants > 0)) return conflict();
      // 检查库存
      const availableQuantity = availableUnits(cartItem.variant ? cartItem.variant.inventory : cartItem.product.inventory);

      if (cartItem.product.trackInventory &&
          !cartItem.product.allowOutOfStock &&
          availableQuantity < quantity) {
        return NextResponse.json(
          {
            success: false,
            error: 'INSUFFICIENT_STOCK',
            message: `库存不足，仅剩 ${availableQuantity} 件`,
            availableQuantity,
          },
          { status: 400 },
        );
      }

      // 更新数量
      const updatedCartItem = await tx.cartItem.update({
        where: { id: itemId },
        data: { quantity },
        include: {
          product: {
            select: {
              id: true, name: true, slug: true, price: true,
              images: {
                select: { url: true, alt: true },
                take: 1,
                orderBy: { sortOrder: 'asc' },
              },
            },
          },
          variant: {
            select: {
              id: true, name: true, sku: true, price: true,
              attributes: true,
            },
          },
        },
      });

      // 格式化响应数据
      const price = Number(updatedCartItem.variant?.price || updatedCartItem.product.price);
      const lineTotal = price * quantity;

      const formattedItem = {
        id: updatedCartItem.id,
        productId: updatedCartItem.productId,
        variantId: updatedCartItem.variantId,
        quantity: updatedCartItem.quantity,
        price,
        lineTotal,
        product: {
          id: updatedCartItem.product.id,
          name: updatedCartItem.product.name,
          slug: updatedCartItem.product.slug,
          image: updatedCartItem.product.images[0]?.url || null,
        },
        variant: updatedCartItem.variant ? {
          id: updatedCartItem.variant.id,
          name: updatedCartItem.variant.name,
          sku: updatedCartItem.variant.sku,
          attributes: updatedCartItem.variant.attributes,
        } : null,
        updatedAt: updatedCartItem.updatedAt,
      };

      return NextResponse.json({
        success: true,
        message: '购物车已更新',
        data: formattedItem,
      });
    });
  } catch (error) {
    console.error('更新购物车项目失败:', error);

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

// 删除购物车项目
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> },
) {
  try {
    const session = await auth();
    
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED', message: '请先登录' },
        { status: 401 },
      );
    }

    const { itemId } = await params;

    const userId = session.user.id;
    return await writeCart(userId, async tx => {
      const row = await tx.cartItem.findFirst({ where: { id: itemId, userId } });
      if (!row) {
        return NextResponse.json({ success: false, error: 'CART_ITEM_NOT_FOUND', message: '购物车项目不存在' }, { status: 404 });
      }
      const expected = request.headers.get('x-cart-quantity');
      if (expected !== null && Number(expected) !== row.quantity) return conflict();
      await tx.cartItem.delete({ where: { id: itemId } });
      return NextResponse.json({ success: true, message: '已从购物车移除' });
    });
  } catch (error) {
    console.error('删除购物车项目失败:', error);
    return NextResponse.json(
      { success: false, error: 'INTERNAL_ERROR', message: '服务器内部错误' },
      { status: 500 },
    );
  }
}
