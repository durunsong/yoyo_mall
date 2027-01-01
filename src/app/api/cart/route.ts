import { forSale } from '@/lib/server/product-operations';
import { blockedInCart, cartPrices, cartSelection } from '@/lib/server/cart-pricing';
import { localizeCatalog } from '@/lib/server/localize-catalog';
import { storefrontFields } from '@/lib/server/storefront-fields';
import { optionImage } from '@/lib/server/variants';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { availableUnits, writeCart } from '@/lib/cart/write';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// 添加到购物车验证
const addToCartSchema = z.object({
  productId: z.string().min(1, '商品ID不能为空'),
  variantId: z.string().min(1).optional(),
  quantity: z.number().int().min(1, '数量必须大于0').max(100, '数量不能超过100'),
});

// 获取购物车内容
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED', message: '请先登录' },
        { status: 401 },
      );
    }

    // 获取用户购物车
    const cartItems = await prisma.cartItem.findMany({
      where: { userId: session.user.id, product: { status: 'PUBLISHED' } },
      include: {
        product: {
          select: {
            id: true, name: true, slug: true, status: true, allowOutOfStock: true,
            images: {
              select: { id: true, url: true, alt: true },
              orderBy: { sortOrder: 'asc' },
            },
            inventory: {
              select: { quantity: true, reservedQuantity: true },
            },
          },
        },
        variant: {
          select: {
            id: true, name: true, sku: true, imageId: (await storefrontFields()).variant.imageId,
            attributes: true,
            inventory: {
              select: { quantity: true, reservedQuantity: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    await localizeCatalog('product', cartItems.map(({ product, variant }) =>
      Object.assign(product, { variant }),
    ));
    const { lines, subtotal } = await cartPrices(prisma, cartItems, cartSelection(request, session.user.id));
    let totalItems = 0;
    const formattedItems = cartItems.map((item, index) => {
      const { price, lineTotal, currency, unavailable } = lines[index];
      totalItems += item.quantity;

      // 计算可用库存
      const availableQuantity = availableUnits(item.variant ? item.variant.inventory : item.product.inventory);

      return {
        id: item.id,
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity,
        price,
        currency,
        unavailable,
        lineTotal,
        product: {
          id: item.product.id,
          name: item.product.name,
          slug: item.product.slug,
          image: optionImage(item.product.images, item.variant?.imageId) ?? null,
          status: item.product.status,
        },
        variant: item.variant ? {
          id: item.variant.id,
          name: item.variant.name,
          sku: item.variant.sku,
          attributes: item.variant.attributes,
        } : null,
        availableQuantity,
        inStock: availableQuantity > 0 || item.product.allowOutOfStock,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      };
    });

    return NextResponse.json({
      success: true,
      data: {
        items: formattedItems,
        summary: {
          totalItems,
          subtotal,
          itemCount: cartItems.length,
        },
      },
    });
  } catch (error) {
    console.error('获取购物车失败:', error);
    return NextResponse.json(
      { success: false, error: 'INTERNAL_ERROR', message: '服务器内部错误' },
      { status: 500 },
    );
  }
}

// 添加商品到购物车
export async function POST(request: NextRequest) {
  try {
    const userId = (await auth())?.user?.id;
    if (!userId) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED', message: '请先登录' }, { status: 401 });
    }
    const { productId, variantId, quantity } = addToCartSchema.parse(await request.json());
    return await writeCart(userId, async tx => {
      if (await blockedInCart(tx, request, userId, { productId, variantId, quantity }))
        return NextResponse.json({ error: 'NOT_FOR_SALE' }, { status: 400 });
      const product = await tx.product.findUnique({
        where: { id: productId, ...forSale(cartSelection(request,userId).split('.')[0]) }, select: { status: true, trackInventory: true, allowOutOfStock: true, inventory: true, _count: { select: { variants: true } } },
      });
      if (!product) {
        return NextResponse.json({ success: false, error: 'PRODUCT_NOT_FOUND', message: '商品不存在' }, { status: 404 });
      }
      if (product.status !== 'PUBLISHED') {
        return NextResponse.json({ success: false, error: 'PRODUCT_NOT_AVAILABLE', message: '商品暂不可购买' }, { status: 400 });
      }
      if (!variantId && product._count.variants) return NextResponse.json({ success: false, error: 'VARIANT_REQUIRED' }, { status: 400 });
      const variant = variantId ? await tx.productVariant.findFirst({
        where: { id: variantId, productId, isActive: true }, select: { inventory: true },
      }) : null;
      if (variantId && !variant) {
        return NextResponse.json({ success: false, error: 'VARIANT_NOT_FOUND', message: '商品变体不存在或不可用' }, { status: 404 });
      }
      const key = { userId, productId, variantId: variantId ?? null };
      const previous = await tx.cartItem.findFirst({ where: key });
      const next = (previous?.quantity ?? 0) + quantity;
      const availableQuantity = availableUnits(variant ? variant.inventory : product.inventory);
      if (product.trackInventory && !product.allowOutOfStock && next > availableQuantity) {
        return NextResponse.json({
          success: false, error: 'INSUFFICIENT_STOCK', message: `库存不足，仅剩 ${availableQuantity} 件`,
          availableQuantity, currentQuantity: previous?.quantity ?? 0,
        }, { status: 400 });
      }
      // Match the existing per-line limit in PUT and order creation.
      if (next > 100) {
        return NextResponse.json({ success: false, error: 'VALIDATION_ERROR', message: '数量不能超过100' }, { status: 400 });
      }
      const data = previous
        ? await tx.cartItem.update({ where: { id: previous.id }, data: { quantity: { increment: quantity } } })
        : await tx.cartItem.create({ data: { ...key, quantity } });
      return NextResponse.json({ success: true, message: '已添加到购物车', data });
    });
  } catch (error) {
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

// 清空购物车
export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED', message: '请先登录' },
        { status: 401 },
      );
    }

    await prisma.cartItem.deleteMany({
      where: { userId: session.user.id },
    });

    console.log('购物车清空成功:', { userId: session.user.id });

    return NextResponse.json({
      success: true,
      message: '购物车已清空',
    });
  } catch (error) {
    console.error('清空购物车失败:', error);
    return NextResponse.json(
      { success: false, error: 'INTERNAL_ERROR', message: '服务器内部错误' },
      { status: 500 },
    );
  }
}
