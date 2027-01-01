import { guardLegacyRelease } from '@/lib/server/product-release';
import { recordChanges } from '@/lib/server/translation-intents';
import { editableFields } from '@/lib/server/catalog-content';
import { verifyDraft } from '@/lib/server/catalog-transfer';
import { isAdmin } from '@/lib/authz';
import { operations, operationFailure, writeOptions, saveQuantity, forSale } from '@/lib/server/product-operations';
import { catalogScope, projectRows } from '@/lib/server/catalog-prices';
import { localizeCatalog } from '@/lib/server/localize-catalog';
import { storefrontFields } from '@/lib/server/storefront-fields';
import { published, reviewStats } from '@/lib/server/reviews';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { revalidateProductPages } from '@/lib/server/revalidate';

const productImageSchema = z.object({
  id: z.string().min(1).optional(),
  url: z.string().url('图片URL格式不正确'),
  alt: z.string().optional().nullable(),
  sortOrder: z.number().int().min(0).optional(),
});

// 商品更新验证
const updateProductSchema = z.object({
  autoTranslate: z.boolean().default(true),
  slug: z.string().trim().min(1).max(255).regex(/^[\p{L}\p{N}_-]+$/u).optional(),
  operations: operations.optional(),
  previousQuantity: z.number().int().nonnegative().nullable().optional(),
  expectedUpdate: z.string().datetime().optional(),
  name: z.string().min(1, '商品名称不能为空').max(255, '商品名称过长').optional(),
  description: z.string().optional(),
  shortDesc: z.string().max(500, '简短描述过长').optional(),
  sku: z.string().min(1, 'SKU不能为空').optional(),
  price: z.number().min(0, '价格不能为负数').optional(),
  comparePrice: z.number().min(0, '对比价格不能为负数').optional().nullable(),
  currency: z.string().optional(),
  weight: z.number().min(0, '重量不能为负数').nullable().optional(),
  dimensions: z.string().optional(),
  categoryId: z.string().optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  isDigital: z.boolean().optional(),
  trackInventory: z.boolean().optional(),
  allowOutOfStock: z.boolean().optional(),
  inventoryQuantity: z.number().int().min(0, '库存不能为负数').max(2147483647).optional(),
  lowStockThreshold: z.number().int().min(0, '低库存阈值不能为负数').max(2147483647).optional(),
  metaTitle: z.string().optional(),
  metaDesc: z.string().optional(),
  tags: z.array(z.string()).optional(),
  images: z.array(productImageSchema).optional(),
});

// 获取单个商品详情
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;

    const fields = await storefrontFields();
    const scope = await catalogScope(new URL(request.url).searchParams);
    const raw = await prisma.product.findUnique({
      where: { id, ...forSale(scope?.market?.countryCode) },
      select: {
        ...fields.product,
        category: {
          select: { id: true, name: true, slug: true },
        },
        images: {
          select: { id: true, url: true, alt: true, sortOrder: true },
          orderBy: { sortOrder: 'asc' },
        },
        variants: {
          where: { isActive: true },
          select: {
            ...fields.variant,
            attributes: true,
            inventory: {
              select: { quantity: true, reservedQuantity: true },
            },
          },
          orderBy: { sortOrder: 'asc' },
        },
        inventory: {
          select: { quantity: true, reservedQuantity: true, lowStockThreshold: true },
        },
        reviews: {
            where: published,
          include: {
            user: {
              select: { id: true, name: true, avatar: true },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        _count: {
          select: { variants: true, reviews: { where: published } },
        },
      },
    });

    if (!raw) {
      return NextResponse.json(
        { success: false, error: 'PRODUCT_NOT_FOUND', message: '商品不存在' },
        { status: 404 },
      );
    }

    // 计算平均评分
    const { averageRating } = (await reviewStats([id])).get(id)!;

    const [product] = await projectRows([raw], scope);
    await localizeCatalog('product', [product]);
    // 计算库存信息
    const availableQuantity = product.inventory
      ? product.inventory.quantity - product.inventory.reservedQuantity
      : 0;

    const formattedProduct = {
      ...product,
      price: product.priceUnavailable ? null : product.price,
      averageRating,
      reviewCount: product._count.reviews,
      availableQuantity,
      inStock: product.marketStock ?? (availableQuantity > 0 || product.allowOutOfStock),
      isLowStock: product.inventory
        ? availableQuantity <= (product.inventory.lowStockThreshold ?? 10)
        : false,
    };

    return NextResponse.json({
      success: true,
      data: formattedProduct,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('获取商品详情失败:', error);
    return NextResponse.json(
      { success: false, error: 'INTERNAL_ERROR', message: '服务器内部错误' },
      { status: 500 },
    );
  }
}

// 更新商品 - 支持PUT和PATCH方法
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return updateProduct(request, params);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return updateProduct(request, params);
}

// 商品更新的核心逻辑
async function updateProduct(
  request: NextRequest,
  params: Promise<{ id: string }>,
) {
  try {
    const { id } = await params;
    const user = (await auth())?.user;
    if (!user?.id || !isAdmin(user.role)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: user?.id ? 403 : 401 });
    const body = await request.json();
    
    // 验证数据
    const validationResult = updateProductSchema.safeParse(body);
    if (!validationResult.success) {
      console.error('验证失败:', validationResult.error);
      return NextResponse.json(
        { 
          success: false, 
          error: 'VALIDATION_ERROR', 
          message: '数据验证失败',
          details: validationResult.error.issues.map(err => ({
            path: err.path.join('.'),
            message: err.message,
          })),
        },
        { status: 400 },
      );
    }
    
    const data = validationResult.data;

    // 检查商品是否存在
    const existingProduct = await prisma.product.findUnique({
      where: { id },
    });

    if (!existingProduct) {
      return NextResponse.json(
        { success: false, error: 'PRODUCT_NOT_FOUND', message: '商品不存在' },
        { status: 404 },
      );
    }

    const existingInventory = await prisma.inventory.findUnique({
      where: { productId: id },
    });

    // 如果更新SKU，检查是否与其他商品冲突
    if (data.sku && data.sku !== existingProduct.sku) {
      const skuExists = await prisma.product.findUnique({
        where: { sku: data.sku },
      });

      if (skuExists) {
        return NextResponse.json(
          { success: false, error: 'SKU_EXISTS', message: 'SKU已存在' },
          { status: 400 },
        );
      }
    }

    // 验证分类是否存在
    if (data.categoryId) {
      const category = await prisma.category.findUnique({
        where: { id: data.categoryId },
      });

      if (!category) {
        return NextResponse.json(
          { success: false, error: 'CATEGORY_NOT_FOUND', message: '分类不存在' },
          { status: 400 },
        );
      }
    }

    const { autoTranslate, operations: draft, expectedUpdate, previousQuantity, images, comparePrice, inventoryQuantity, lowStockThreshold, trackInventory, ...rest } = data;
    if (draft && (!expectedUpdate || (inventoryQuantity !== undefined && previousQuantity === undefined))) throw Error('STALE');
    const { variants, ...publication } = draft ?? {};
    const updateData = { ...rest, ...publication, trackInventory, comparePrice };

    if (comparePrice !== undefined) {
      updateData.comparePrice =
        typeof comparePrice === 'number' && comparePrice > 0 ? comparePrice : null;
    }

    // Only an explicit slug edit rotates the URL. The database also guards races and imports.
    if (data.slug && await prisma.catalogPath.findFirst({ where: { kind: 'products', segment: data.slug, resource: { not: id } } })) {
      return NextResponse.json({ success: false, error: 'SLUG_EXISTS', message: 'URL 标识已使用' }, { status: 409 });
    }
    await prisma.$transaction(async (tx) => {
      const before = await editableFields(tx, 'product', id);
      const product = await tx.product.update({
        where: { id, updatedAt: expectedUpdate ?? existingProduct.updatedAt },
        data: updateData,
      });

      if (images) {
        const existing = await tx.productImage.findMany({
          where: { productId: id }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
        const remaining = new Map(existing.map(image => [image.id, image]));
        const explicit = new Set(images.map(image => image.id).filter(Boolean));
        for (const [index, image] of images.entries()) {
          // Older editors send URLs only. Never reuse an ID reserved by an explicit edit.
          const previous = image.id ? remaining.get(image.id) : existing.find(old =>
            remaining.has(old.id) && !explicit.has(old.id) && old.url === image.url,
          );
          if (image.id && !previous) throw new Error('INVALID_IMAGE_ID');
          const values = { url: image.url, alt: image.alt === undefined ? previous?.alt : image.alt,
            sortOrder: image.sortOrder ?? index };
          if (previous) {
            remaining.delete(previous.id);
            await tx.productImage.update({ where: { id: previous.id, productId: id }, data: values });
          } else {
            await tx.productImage.create({ data: { productId: id, ...values } });
          }
        }
        if (remaining.size) {
          const removed = [...remaining.keys()];
          await tx.productVariant.updateMany({ where: { productId: id, imageId: { in: removed } }, data: { imageId: null } });
          await tx.productImage.deleteMany({ where: { productId: id, id: { in: removed } } });
        }
      }

      if (
        inventoryQuantity !== undefined ||
        lowStockThreshold !== undefined ||
        trackInventory !== undefined
      ) {
        const shouldTrack = trackInventory ?? existingProduct.trackInventory;

        if (shouldTrack) {
          await saveQuantity(tx, { productId: id }, inventoryQuantity, lowStockThreshold, previousQuantity);
        } else if (existingInventory) {
          // 已建单仍按原库存 ID 结算，不能删除仍在持有的库存。
          await tx.inventory.deleteMany({
            where: { productId: id, reservedQuantity: 0 },
          });
        }
      }
      if (variants) await writeOptions(tx, product, variants);
      else if (rest.sku && await tx.productVariant.findFirst({ where: { sku: product.sku } })) throw Error('SKU');
      if (rest.status === 'PUBLISHED' && existingProduct.status !== 'PUBLISHED') await verifyDraft(tx, id);
      if (product.status === 'PUBLISHED') {
        const after = await editableFields(tx, 'product', id);
        const changed = before.length !== after.length || before.some((f, i) =>
          f.original !== after[i].original || f.resource !== after[i].resource || f.field !== after[i].field);
        if (existingProduct.status !== 'PUBLISHED' || changed || product.categoryId !== existingProduct.categoryId)
          await guardLegacyRelease(tx, id);
        if (rest.status === 'PUBLISHED' && await tx.productCopyDraft.findUnique({ where: { productId: id } }))
          throw Error('REVIEW_COPY');
      }
      if (autoTranslate) await recordChanges(tx, id, user.id!, before);
    }, { isolationLevel: 'Serializable' });

    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        category: {
          select: { id: true, name: true, slug: true },
        },
        images: {
          select: { id: true, url: true, alt: true, sortOrder: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });

    if (!product) {
      return NextResponse.json(
        { success: false, error: 'PRODUCT_NOT_FOUND', message: '商品不存在' },
        { status: 404 },
      );
    }

    console.log('商品更新成功:', {
      productId: product.id,
      name: product.name,
      sku: product.sku,
    });

    await revalidateProductPages();

    return NextResponse.json({
      success: true,
      message: '商品更新成功',
      data: product,
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'INVALID_IMAGE_ID') {
      return NextResponse.json({ success: false, error: 'INVALID_IMAGE_ID' }, { status: 400 });
    }
    const failure = operationFailure(error);
    if (failure) return failure;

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

// 删除商品
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = (await auth())?.user;
    if (!user?.id || !isAdmin(user.role)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: user?.id ? 403 : 401 });
    const { id } = await params;

    // 检查商品是否存在
    const existingProduct = await prisma.product.findUnique({
      where: { id },
      include: {
        _count: {
          select: { orderItems: true },
        },
      },
    });

    if (!existingProduct) {
      return NextResponse.json(
        { success: false, error: 'PRODUCT_NOT_FOUND', message: '商品不存在' },
        { status: 404 },
      );
    }

    // 检查是否有相关订单，如果有则不能删除
    if (existingProduct._count.orderItems > 0) {
      return NextResponse.json(
        { 
          success: false, 
          error: 'PRODUCT_HAS_ORDERS', 
          message: '该商品存在相关订单，无法删除。建议将商品状态设为归档。', 
        },
        { status: 400 },
      );
    }

    // 删除相关的库存记录、图片、变体等
    await prisma.$transaction([
      // 删除库存记录
      prisma.inventory.deleteMany({
        where: { productId: id },
      }),
      // 删除商品图片
      prisma.productImage.deleteMany({
        where: { productId: id },
      }),
      // 删除商品变体（包含变体属性）
      prisma.productVariant.deleteMany({
        where: { productId: id },
      }),
      // 删除商品评价
      prisma.review.deleteMany({
        where: { productId: id },
      }),
      // 删除心愿单项目
      prisma.wishlistItem.deleteMany({
        where: { productId: id },
      }),
      // 最后删除商品
      prisma.product.delete({
        where: { id },
      }),
    ]);

    console.log('商品删除成功:', {
      productId: id,
      name: existingProduct.name,
      sku: existingProduct.sku,
    });

    await revalidateProductPages();

    return NextResponse.json({
      success: true,
      message: '商品删除成功',
    });
  } catch (error) {
    console.error('删除商品失败:', error);
    return NextResponse.json(
      { success: false, error: 'INTERNAL_ERROR', message: '服务器内部错误' },
      { status: 500 },
    );
  }
}
