import { invalidatePublic } from '@/lib/server/public-cache';
import { catalogWriteError } from '@/lib/server/catalog-path';
import { forSale } from '@/lib/server/product-operations';
import { catalogScope } from '@/lib/server/catalog-prices';
import { localizeCatalog } from '@/lib/server/localize-catalog';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/authz';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

// 分类查询参数验证
const categoryQuerySchema = z.object({
  includeProducts: z.coerce.boolean().default(false),
  parentId: z.string().nullable().optional(),
  isActive: z.coerce.boolean().optional(),
  sortBy: z.enum(['name', 'sortOrder', 'createdAt']).nullable().default('sortOrder'),
  sortOrder: z.enum(['asc', 'desc']).nullable().default('asc'),
});

// 分类创建验证
const createCategorySchema = z.object({
  name: z.string().min(1, '分类名称不能为空').max(100, '分类名称过长'),
  slug: z.string().min(1, 'URL标识不能为空').max(100, 'URL标识过长'),
  description: z.string().max(500, '描述过长').optional(),
  image: z.string().url('图片URL格式不正确').optional(),
  parentId: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().min(0).default(0),
});

// 分类更新验证
const updateCategorySchema = createCategorySchema.partial();

// 获取分类列表
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    
    // 只传递存在的参数给schema
    const params: any = {};
    const includeProducts = searchParams.get('includeProducts');
    const parentId = searchParams.get('parentId');
    const isActive = searchParams.get('isActive');
    const sortBy = searchParams.get('sortBy');
    const sortOrder = searchParams.get('sortOrder');
    
    if (includeProducts !== null) params.includeProducts = includeProducts;
    if (parentId !== null) params.parentId = parentId;
    if (isActive !== null) params.isActive = isActive;
    if (sortBy !== null) params.sortBy = sortBy;
    if (sortOrder !== null) params.sortOrder = sortOrder;
    
    const query = categoryQuerySchema.parse(params);

    // 构建查询条件
    const management = searchParams.get('scope') === 'admin';
    if (management) await requireAdmin();
    const publishedProducts = forSale((await catalogScope())?.market?.countryCode);
    const where: Prisma.CategoryWhereInput = management ? {} : { isActive: true };
    
    if (query.parentId !== undefined) {
      where.parentId = query.parentId || null;
    }
    
    if (management && query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    // 构建包含关系
    const include: any = {
      parent: {
        select: { id: true, name: true, slug: true },
      },
      children: {
        select: { id: true, name: true, slug: true, isActive: true },
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
      },
      _count: {
        select: { products: management ? true : { where: publishedProducts } },
      },
    };

    if (query.includeProducts) {
      include.products = {
        select: {
          id: true,
          name: true,
          slug: true,
          price: true,
          status: true,
          images: {
            select: { id: true, url: true, alt: true },
            take: 1,
            orderBy: { sortOrder: 'asc' },
          },
        },
        where: publishedProducts,
        take: 10,
        orderBy: { createdAt: 'desc' },
      };
    }

    const sortField = query.sortBy ?? 'sortOrder';
    const sortDirection = query.sortOrder ?? 'asc';
    const orderBy: Prisma.CategoryOrderByWithRelationInput = {
      [sortField]: sortDirection,
    };

    const categories = await prisma.category.findMany({
      where,
      include,
      orderBy,
    });

    if (!management && query.parentId !== '') await localizeCatalog('category', categories);
    // 递归计算分类及其所有子分类的商品总数
    const calculateTotalProducts = (categoryId: string, allCats: any[]): number => {
      const category = allCats.find(c => c.id === categoryId);
      if (!category) return 0;
      
      // 当前分类的商品数
      let total = category._count?.products || 0;
      
      // 递归计算所有子分类的商品数
      const childCategories = allCats.filter(c => c.parentId === categoryId);
      for (const child of childCategories) {
        total += calculateTotalProducts(child.id, allCats);
      }
      
      return total;
    };

    // 如果查询所有根分类，构建树形结构
    if (query.parentId === null || query.parentId === '') {
      const buildCategoryTree = (cats: any[], parentId: string | null = null): any[] => {
        return cats
          .filter(cat => cat.parentId === parentId)
          .map(cat => ({
            ...cat,
            children: buildCategoryTree(cats, cat.id),
          }));
      };

      const allCategories = await prisma.category.findMany({
        where: { isActive: where.isActive },
        include,
        orderBy,
      });

      if (!management) await localizeCatalog('category', allCategories);
      // 为每个分类计算包含子分类的商品总数
      const categoriesWithTotalCount = allCategories.map(cat => ({
        ...cat,
        _count: {
          ...cat._count,
          products: calculateTotalProducts(cat.id, allCategories),
        },
      }));

      const tree = buildCategoryTree(categoriesWithTotalCount);
      
      return NextResponse.json({
        success: true,
        data: tree,
        meta: {
          total: allCategories.length,
          rootCount: tree.length,
        },
      });
    }

    // 为非树形结构查询也计算总商品数
    const allCategoriesForCount = await prisma.category.findMany({
      where: { isActive: where.isActive },
      include: {
        _count: {
          select: { products: management ? true : { where: publishedProducts } },
        },
      },
    });

    const categoriesWithTotalCount = categories.map(cat => ({
      ...cat,
      _count: {
        ...cat._count,
        products: calculateTotalProducts(cat.id, allCategoriesForCount),
      },
    }));

    return NextResponse.json({
      success: true,
      data: categoriesWithTotalCount,
      meta: {
        total: categories.length,
        parentId: query.parentId,
      },
    });
  } catch (error) {
    if (error instanceof Error && 'status' in error && (error.status === 401 || error.status === 403)) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.status });
    }
    console.error('获取分类列表失败:', error);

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

// 创建分类
export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await request.json();
    const data = createCategorySchema.parse(body);

    // 检查slug是否已存在
    const existingCategory = await prisma.catalogPath.findUnique({
      where: { kind_segment: { kind: 'categories', segment: data.slug } },
    });

    if (existingCategory) {
      return NextResponse.json(
        { success: false, error: 'SLUG_EXISTS', message: 'URL标识已存在' },
        { status: 400 },
      );
    }

    // 如果指定了父级分类，验证其是否存在
    if (data.parentId) {
      const parentCategory = await prisma.category.findUnique({
        where: { id: data.parentId },
      });

      if (!parentCategory) {
        return NextResponse.json(
          { success: false, error: 'PARENT_NOT_FOUND', message: '父级分类不存在' },
          { status: 400 },
        );
      }
    }

    // 创建分类
    const category = await prisma.category.create({
      data,
      include: {
        parent: {
          select: { id: true, name: true, slug: true },
        },
        _count: {
          select: { products: true, children: true },
        },
      },
    });

    console.log('分类创建成功:', {
      categoryId: category.id,
      name: category.name,
      slug: category.slug,
      parentId: category.parentId,
    });

    invalidatePublic('catalog');
    return NextResponse.json({
      success: true,
      message: '分类创建成功',
      data: category,
    }, { status: 201 });
  } catch (error) {
    const denied = catalogWriteError(error);
    if (denied) return denied;
    console.error('创建分类失败:', error);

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
