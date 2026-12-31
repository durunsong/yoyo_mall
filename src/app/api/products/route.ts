import { guardLegacyRelease } from '@/lib/server/product-release';
import { recordChanges } from '@/lib/server/translation-intents';
import { operations, operationFailure, writeOptions } from '@/lib/server/product-operations';
import { priceFields } from '@/lib/server/catalog-prices';
import { queryPublishedProducts } from '@/lib/server/products';
import type { Prisma } from '@prisma/client';
import { localizeCatalog } from '@/lib/server/localize-catalog';
import { storefrontFields } from '@/lib/server/storefront-fields';
import { published, reviewStats } from '@/lib/server/reviews';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { isAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { revalidateProductPages } from '@/lib/server/revalidate';

// 规范化 slug：允许中文与数字，去除首尾连接符
function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// 商品查询参数验证
const productQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(21474836).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().optional(),
  category: z.string().optional(),
  sortBy: z.enum(['name', 'price', 'createdAt', 'sales', 'relevance']).optional().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
});

const productImageSchema = z.object({
  url: z.string().url('图片URL格式不正确'),
  alt: z.string().optional().nullable(),
  sortOrder: z.number().int().min(0).optional(),
});

// 商品创建验证
const createProductSchema = z.object({
  autoTranslate: z.boolean().default(true),
  operations: operations.optional(),
  name: z.string().min(1, '商品名称不能为空').max(255, '商品名称过长'),
  slug: z.string().optional(),
  description: z.string().optional(),
  shortDesc: z.string().max(500, '简短描述过长').optional(),
  sku: z.string().min(1, 'SKU不能为空'),
  price: z.number().min(0, '价格不能为负数'),
  comparePrice: z.number().min(0, '对比价格不能为负数').optional().nullable(),
  currency: z.string().default('USD'),
  weight: z.number().min(0, '重量不能为负数').nullable().optional(),
  dimensions: z.string().optional(),
  categoryId: z.string().min(1, '分类ID不能为空'),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).default('DRAFT'),
  isDigital: z.boolean().default(false),
  trackInventory: z.boolean().default(true),
  allowOutOfStock: z.boolean().default(false),
  inventoryQuantity: z.number().int().min(0, '库存不能为负数').max(2147483647).optional().default(0),
  lowStockThreshold: z.number().int().min(0, '低库存阈值不能为负数').max(2147483647).optional().default(10),
  metaTitle: z.string().optional(),
  metaDesc: z.string().optional(),
  tags: z.array(z.string()).default([]),
  images: z.array(productImageSchema).optional(),
});

// 获取商品列表
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const management = searchParams.get('scope') === 'admin';
    const query = productQuerySchema.parse({
      ...Object.fromEntries(searchParams),
      limit: searchParams.get('limit') ?? (management ? 20 : 10),
      sortOrder: searchParams.get('sortOrder') ??
        (management || !['name', 'price'].includes(searchParams.get('sortBy') ?? '') ? 'desc' : 'asc'),
    });
    if (management) {
      if (query.sortBy === 'sales' || query.sortBy === 'relevance') return NextResponse.json({ success: false }, { status: 400 });
      const session = await auth();
      if (!session?.user?.id) {
        return NextResponse.json({ success: false, error: 'UNAUTHORIZED' }, { status: 401 });
      }
      if (!isAdmin(session.user.role)) {
        return NextResponse.json({ success: false, error: 'FORBIDDEN' }, { status: 403 });
      }
    }

    const { product } = await storefrontFields();
    const select = {
      ...product,
      variants: priceFields.variants,
      category: {
        select: { id: true, name: true, slug: true },
      },
      images: {
        select: { id: true, url: true, alt: true, sortOrder: true },
        orderBy: { sortOrder: 'asc' },
        ...(management ? {} : { take: 3 }),
      },
      inventory: {
        select: { quantity: true, reservedQuantity: true, lowStockThreshold: true },
      },
      reviews: {
        where: published,
        select: { rating: true },
      },
      _count: {
        select: { variants:true, reviews: { where: published } },
      },
    } satisfies Prisma.ProductSelect;
    const read = (args: Pick<Prisma.ProductFindManyArgs, 'where' | 'orderBy' | 'skip' | 'take'>) =>
      prisma.product.findMany({ ...args, select });
    const adminList = async () => {
      // 如果指定了分类，获取该分类及其所有子分类的ID列表
      let categoryIds: string[] = [];
      if (query.category) {
        // 递归获取所有子分类ID
        const getAllChildCategoryIds = async (categoryId: string): Promise<string[]> => {
          const childCategories = await prisma.category.findMany({
            where: { parentId: categoryId },
            select: { id: true },
          });

          let ids = [categoryId];
          for (const child of childCategories) {
            const childIds = await getAllChildCategoryIds(child.id);
            ids = [...ids, ...childIds];
          }

          return ids;
        };

        categoryIds = await getAllChildCategoryIds(query.category);
      }

      // 构建查询条件
      const where: Prisma.ProductWhereInput = {
        ...(searchParams.get('id') ? { id: searchParams.get('id')! } : {}),
        AND: [
          // 搜索条件
          query.search ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
              { sku: { contains: query.search, mode: 'insensitive' } },
              { tags: { has: query.search } },
            ],
          } : {},
          // 分类筛选（包含该分类及其所有子分类）
          categoryIds.length > 0 ? { categoryId: { in: categoryIds } } : {},
          query.status ? { status: query.status } : {},
          // 价格范围筛选
          query.minPrice !== undefined || query.maxPrice !== undefined ? {
            price: {
              ...(query.minPrice !== undefined && { gte: query.minPrice }),
              ...(query.maxPrice !== undefined && { lte: query.maxPrice }),
            },
          } : {},
        ],
      };

      return prisma.$transaction(async tx => {
        const [products, total] = await Promise.all([
          tx.product.findMany({ where, select, orderBy: { [query.sortBy]: query.sortOrder },
            skip: (query.page - 1) * query.limit, take: query.limit }),
          tx.product.count({ where }),
        ]);
        const details = await tx.product.findMany({
          where: { id: { in: products.map(p => p.id) } },
          select: {
            id: true, brand: true, saleCountries: true, saleFrom: true, saleUntil: true,
            variants: { include: { inventory: true, attributes: { select: { name: true, value: true } } }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
            reviews: { select: { id: true, title: true, content: true, rating: true, isPublished: true }, orderBy: { createdAt: 'desc' }, take: 10 },
          },
        });
        return { products: products.map(product => ({ ...product, editor: details.find(d => d.id === product.id) })), total };
      }, { isolationLevel: 'RepeatableRead' });
    };
    const { products, total } = management ? await adminList() : await queryPublishedProducts(
      { ...query, inStock: searchParams.get('inStock') === '1' }, read, searchParams,
    );

    if (!management) await localizeCatalog('product', products);
    // 处理商品数据
    const stats = await reviewStats(products.map(p => p.id));
    const formattedProducts = products.map(product => ({
      ...product,
      variants: undefined,
      averageRating: stats.get(product.id)!.averageRating,
      reviewCount: product._count.reviews,
      availableQuantity: product.inventory
        ? product.inventory.quantity - product.inventory.reservedQuantity
        : 0,
      inStock: 'marketStock' in product ? product.marketStock : product.inventory
        ? (product.inventory.quantity - product.inventory.reservedQuantity) > 0
        : false,
    }));

    // 分页信息
    const pagination = {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(management ? 0 : 1, Math.ceil(total / query.limit)),
      hasNext: query.page < Math.ceil(total / query.limit),
      hasPrev: query.page > 1,
    };

    return NextResponse.json({
      success: true,
      data: formattedProducts,
      pagination,
      filters: {
        search: query.search,
        category: query.category,
        status: query.status,
        priceRange: {
          min: query.minPrice,
          max: query.maxPrice,
        },
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('获取商品列表失败:', error instanceof Error ? error.name : 'Unknown');

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { 
          success: false, 
          error: 'VALIDATION_ERROR', 
          message: '请求参数无效',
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

// 创建商品
export async function POST(request: NextRequest) {
  try {
    const user = (await auth())?.user;
    if (!user?.id || !isAdmin(user.role)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: user?.id ? 403 : 401 });
    const body = await request.json();
    const data = createProductSchema.parse(body);

    // 检查SKU是否已存在
    const existingProduct = await prisma.product.findUnique({
      where: { sku: data.sku },
    });

    if (existingProduct) {
      return NextResponse.json(
        { success: false, error: 'SKU_EXISTS', message: 'SKU已存在' },
        { status: 400 },
      );
    }

    // 验证分类是否存在
    const category = await prisma.category.findUnique({
      where: { id: data.categoryId },
    });

    if (!category) {
      return NextResponse.json(
        { success: false, error: 'CATEGORY_NOT_FOUND', message: '分类不存在' },
        { status: 400 },
      );
    }

    // 创建商品
    const {
      autoTranslate,
      operations: draft,
      images = [],
      comparePrice,
      inventoryQuantity = 0,
      lowStockThreshold = 10,
      ...productData
    } = data;
    const normalizedComparePrice =
      typeof comparePrice === 'number' && comparePrice > 0 ? comparePrice : null;
    // 优先使用前端传来的 slug；否则根据名称生成。为空则兜底为时间戳。
    const rawSlug = data.slug && data.slug.trim() ? data.slug : productData.name;
    const baseSlug = slugify(rawSlug) || `p-${Date.now()}`;
    // Explicit slugs may not take over a historical link. Derived names may use a suffix.
    const reserved = await prisma.catalogPath.findUnique({
      where: { kind_segment: { kind: 'products', segment: baseSlug } },
    });
    if (data.slug?.trim() && reserved) {
      return NextResponse.json({ success: false, error: 'SLUG_EXISTS', message: 'URL 标识已使用' }, { status: 409 });
    }
    const slug = reserved ? `${baseSlug}-${Date.now()}` : baseSlug;

    const { variants, ...publication } = draft ?? {};
    const product = await prisma.$transaction(async tx => {
      const product = await tx.product.create({
        data: {
          ...productData,
          ...publication,
          comparePrice: normalizedComparePrice,
          slug,
          images: images.length
            ? {
                create: images.map((image, index) => ({
                  url: image.url,
                  alt: image.alt ?? `${productData.name} 图片 ${index + 1}`,
                  sortOrder: image.sortOrder ?? index,
                })),
              }
            : undefined,
        },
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

      // 如果启用库存跟踪，创建库存记录
      if (productData.trackInventory) {
        await tx.inventory.create({
          data: {
            productId: product.id,
            quantity: inventoryQuantity,
            reservedQuantity: 0,
            lowStockThreshold,
          },
        });
      }

      if (variants) await writeOptions(tx, product, variants);
      else if (await tx.productVariant.findFirst({ where: { sku: product.sku } })) throw Error('SKU');
      if (product.status === 'PUBLISHED') await guardLegacyRelease(tx);
      if (autoTranslate) await recordChanges(tx, product.id, user.id!);
      return product;
    }, { isolationLevel: 'Serializable' });

    console.log('商品创建成功:', {
      productId: product.id,
      name: product.name,
      sku: product.sku,
    });

    await revalidateProductPages();

    return NextResponse.json(
      {
        success: true,
        message: '商品创建成功',
        data: product,
      },
      { status: 201 },
    );
  } catch (error) {
    const failure = operationFailure(error);
    if (failure) return failure;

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
