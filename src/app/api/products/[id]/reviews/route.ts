/**
 * 商品评价API
 * 获取商品的所有评价和创建新评价
 */

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { acceptsReviews, published, reviewStats } from '@/lib/server/reviews';
import { Prisma } from '@prisma/client';
import { z } from 'zod';

/**
 * 创建评价验证schema
 */
const createReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().min(1).max(200).optional(),
  content: z.string().min(1).max(2000).optional(),
  images: z.array(z.string().url()).max(5).optional(),
});

/**
 * GET - 获取商品评价列表
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: productId } = await params;

    // 解析查询参数
    const { searchParams } = new URL(request.url);
    const input = z
      .object({
        page: z.coerce.number().int().min(1).max(21474836).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(10),
        rating: z.coerce.number().int().min(1).max(5).optional(),
        sortBy: z.enum(['createdAt', 'rating']).default('createdAt'),
        sortOrder: z.enum(['asc', 'desc']).default('desc'),
      })
      .safeParse(Object.fromEntries(searchParams));
    if (!input.success)
      return NextResponse.json(
        { success: false, error: 'INVALID_FILTER' },
        { status: 400 },
      );
    const { page, limit, rating, sortBy, sortOrder } = input.data;
    const where = { productId, ...published, rating };

    // 计算分页
    const skip = (page - 1) * limit;

    // 查询评价列表
    const [reviews, total, stats] = await Promise.all([
      prisma.review.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ [sortBy]: sortOrder }, { id: 'desc' }],
        include: {
          user: {
            select: {
              id: true,
              name: true,
              avatar: true,
            },
          },
        },
      }),
      prisma.review.count({ where }),
      reviewStats([productId]),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        reviews,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasMore: page < Math.ceil(total / limit),
        },
        statistics: stats.get(productId),
      },
    });
  } catch (error) {
    console.error('获取评价列表失败:', error);
    return NextResponse.json(
      { success: false, error: '获取评价列表失败' },
      { status: 500 },
    );
  }
}

/**
 * POST - 创建商品评价
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: productId } = await params;

    // 验证用户登录
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json(
        { success: false, error: '请先登录' },
        { status: 401 },
      );
    }

    // 获取用户ID
    const user = await prisma.user.findUnique({
      where: { email: session.user.email },
      select: { id: true },
    });

    if (!user) {
      return NextResponse.json(
        { success: false, error: '用户不存在' },
        { status: 404 },
      );
    }

    if (!(await acceptsReviews()))
      return NextResponse.json(
        { success: false, error: 'REVIEWS_DISABLED' },
        { status: 403 },
      );
    // 验证商品是否存在
    const product = await prisma.product.findUnique({
      where: { id: productId, status: 'PUBLISHED' },
      select: { id: true },
    });

    if (!product) {
      return NextResponse.json(
        { success: false, error: '商品不存在' },
        { status: 404 },
      );
    }

    // 检查用户是否购买过该商品
    const hasPurchased = await prisma.orderItem.findFirst({
      where: {
        productId,
        order: {
          userId: user.id,
          status: 'DELIVERED',
        },
      },
    });

    // 解析请求体
    const body = await request.json();
    const validatedData = createReviewSchema.parse(body);

    const include = {
      user: { select: { id: true, name: true, avatar: true } },
    };
    try {
      const review = await prisma.review.create({
        data: {
          ...validatedData,
          images: validatedData.images ?? [],
          productId,
          userId: user.id,
          isVerified: !!hasPurchased,
          isPublished: true,
        },
        include,
      });
      return NextResponse.json({ success: true, data: review });
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== 'P2002'
      )
        throw error;
      const existing = await prisma.review.findUnique({
        where: { productId_userId: { productId, userId: user.id } },
        include,
      });
      if (!existing?.isPublished)
        return NextResponse.json(
          { success: false, error: 'REVIEW_UNAVAILABLE' },
          { status: 409 },
        );
      return NextResponse.json({
        success: true,
        replayed: true,
        data: existing,
      });
    }
  } catch (error) {
    console.error('创建评价失败:', error);

    // Zod验证错误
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
      { success: false, error: '创建评价失败' },
      { status: 500 },
    );
  }
}
