import { conversionReport } from '@/lib/server/market-conversion';
import { reportingOptions } from '@/lib/server/reporting-currency';
/**
 * 管理后台 - 数据分析API
 * 提供销售数据、用户统计、商品分析等
 */

import { NextRequest, NextResponse } from 'next/server';
import { queueWhere } from '@/lib/admin-navigation';
import { isAdmin } from '@/lib/admin-access';
import { searchReport } from '@/lib/server/search-outcomes';
import { commerceReport } from '@/lib/server/commerce-report';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

/**
 * GET - 获取数据分析统计
 */
export async function GET(request: NextRequest) {
  try {
    // 验证管理员权限
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json(
        { success: false, error: '未授权' },
        { status: 401 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: session.user.email },
      select: { role: true },
    });

    // 检查是否有管理员权限（ADMIN 或 SUPER_ADMIN）
    if (!isAdmin(user?.role)) {
      return NextResponse.json(
        { success: false, error: '需要管理员权限' },
        { status: 403 },
      );
    }

    // 解析查询参数
    const { searchParams } = new URL(request.url);
    const period = searchParams.get('period') || '30'; // 默认30天
    const days = Number(period);
    const ambiguous = ['from', 'to'].some(
      key =>
        searchParams.has(key) &&
        !/^\d{4}-\d{2}-\d{2}(?:T.+(?:Z|[+-]\d{2}:\d{2}))?$/.test(
          searchParams.get(key) ?? '',
        ),
    );
    const to = new Date(searchParams.get('to') ?? Date.now());
    const from = new Date(searchParams.get('from') ?? +to - days * 86400000);
    if (
      ambiguous ||
      !Number.isInteger(days) ||
      days < 1 ||
      days > 366 ||
      !(from < to) ||
      +to - +from > 366 * 86400000
    ) {
      return NextResponse.json(
        { success: false, error: 'INVALID_PERIOD' },
        { status: 400 },
      );
    }
    const options = reportingOptions.safeParse({ timeZone:searchParams.get('timeZone')??'UTC',target:searchParams.get('reportCurrency')??'USD' });
    if(!options.success)return NextResponse.json({ error:'INVALID_REPORT_OPTIONS' },{ status:400 });
    const commerce = await commerceReport(from, to,searchParams.has('reportCurrency')?options.data:undefined);
    if(searchParams.get('conversion')==='1')return NextResponse.json({ success:true,data:await conversionReport(commerce,searchParams) });
    if(searchParams.has('reportCurrency'))return NextResponse.json({ success:true,data:{ commerce } });
    // Legacy revenue series has only one numeric slot. Never combine currencies in it.
    const currency =
      (
        await prisma.systemSettings.findUnique({
          where: { id: 'global' },
          select: { defaultCurrency: true },
        })
      )?.defaultCurrency ?? 'USD';

    // 计算日期范围
    const now = new Date();
    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - days);

    // 并行查询所有统计数据
    const [
      // 总览统计
      totalOrders,
      totalRevenue,
      totalUsers,
      totalProducts,
      
      // 状态统计
      pendingOrders,
      processingOrders,
      completedOrders,
      
      // 趋势数据（最近N天）
      recentOrders,
      recentUsers,
      

      
      // 最近订单
      latestOrders,
    ] = await Promise.all([
      // 总订单数
      prisma.order.count(),
      
      // 总营收（只统计已完成订单）
      prisma.order.aggregate({
        where: {
          status: 'DELIVERED', currency,
        },
        _sum: {
          totalAmount: true,
        },
      }),
      
      // 总用户数（排除管理员）
      prisma.user.count({
        where: {
          role: 'CUSTOMER',
        },
      }),
      
      // 总商品数
      prisma.product.count(),
      
      prisma.order.count({ where: queueWhere('PENDING') }),
      prisma.order.count({ where: queueWhere('ACTIVE') }),
      prisma.order.count({ where: queueWhere('DELIVERED') }),

      // 最近N天的订单（按天分组）
      prisma.order.findMany({
        where: {
          createdAt: {
            gte: startDate,
          },
        },
        select: {
          id: true,
          totalAmount: true, currency: true,
          status: true,
          createdAt: true,
        },
        orderBy: {
          createdAt: 'desc',
        },
      }),
      
      // 最近N天的新用户
      prisma.user.findMany({
        where: {
          createdAt: {
            gte: startDate,
          },
          role: 'CUSTOMER',
        },
        select: {
          id: true,
          createdAt: true,
        },
      }),
      
      // 最近10个订单
      prisma.order.findMany({
        take: 10,
        orderBy: {
          createdAt: 'desc',
        },
        select: {
          id: true,
          orderNumber: true, currency: true,
          status: true,
          totalAmount: true,
          createdAt: true,
          user: {
            select: {
              name: true,
              email: true,
            },
          },
        },
      }),
    ]);

    // 处理趋势数据：按天分组统计
    const ordersChart: { [key: string]: { count: number; revenue: number } } = {};
    const usersChart: { [key: string]: number } = {};

    // 初始化所有日期
    for (let i = 0; i < days; i++) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      const dateKey = date.toISOString().split('T')[0];
      ordersChart[dateKey] = { count: 0, revenue: 0 };
      usersChart[dateKey] = 0;
    }

    // 统计订单数据
    recentOrders.forEach((order) => {
      const dateKey = order.createdAt.toISOString().split('T')[0];
      if (ordersChart[dateKey]) {
        ordersChart[dateKey].count++;
        if (order.status === 'DELIVERED' && order.currency === currency) {
          ordersChart[dateKey].revenue += Number(order.totalAmount);
        }
      }
    });

    // 统计用户数据
    recentUsers.forEach((user) => {
      const dateKey = user.createdAt.toISOString().split('T')[0];
      if (usersChart[dateKey]) {
        usersChart[dateKey]++;
      }
    });

    // 转换为数组格式，按日期排序
    const ordersChartData = Object.keys(ordersChart)
      .sort()
      .map((date) => ({
        date,
        count: ordersChart[date].count,
        revenue: ordersChart[date].revenue,
      }));

    const usersChartData = Object.keys(usersChart)
      .sort()
      .map((date) => ({
        date,
        count: usersChart[date],
      }));

    // 获取热门商品详情
    const ranked = commerce.groups
      .flatMap(group =>
        group.products.map(product => ({
          ...product,
          currency: group.currency,
        })),
      )
      .sort((a, b) => b.units - a.units)
      .slice(0, 10);
    const details = await prisma.product.findMany({
      where: { id: { in: ranked.map(row => row.id) } },
      select: {
        id: true,
        price: true,
        images: { take: 1, select: { url: true } },
      },
    });
    const topProductsData = ranked.map(row => {
      const product = details.find(item => item.id === row.id);
      return {
        currency: row.currency,
        id: row.id,
        name: row.name,
        orderCount: row.orders,
        totalQuantity: row.units,
        price: product?.price ?? 0,
        image: product?.images[0]?.url ?? null,
      };
    });

    const previousPeriodStart = new Date(startDate);
    previousPeriodStart.setDate(previousPeriodStart.getDate() - days);
    
    const [previousOrders, previousUsers, previousRevenue] = await Promise.all([
      prisma.order.count({
        where: {
          createdAt: {
            gte: previousPeriodStart,
            lt: startDate,
          },
        },
      }),
      prisma.user.count({
        where: {
          createdAt: {
            gte: previousPeriodStart,
            lt: startDate,
          },
          role: 'CUSTOMER',
        },
      }),
      prisma.order.aggregate({
        where: {
          createdAt: {
            gte: previousPeriodStart,
            lt: startDate,
          },
          status: 'DELIVERED', currency,
        },
        _sum: {
          totalAmount: true,
        },
      }),
    ]);

    // 计算增长率
    const currentPeriodOrders = recentOrders.length;
    const currentPeriodUsers = recentUsers.length;
    const currentPeriodRevenue = recentOrders
      .filter((o) => o.status === 'DELIVERED' && o.currency === currency)
      .reduce((sum, o) => sum + Number(o.totalAmount), 0);

    const ordersGrowth = previousOrders > 0 
      ? ((currentPeriodOrders - previousOrders) / previousOrders) * 100 
      : 0;
    const usersGrowth = previousUsers > 0 
      ? ((currentPeriodUsers - previousUsers) / previousUsers) * 100 
      : 0;
    const revenueGrowth = previousRevenue._sum.totalAmount 
      ? ((currentPeriodRevenue - Number(previousRevenue._sum.totalAmount)) / Number(previousRevenue._sum.totalAmount)) * 100 
      : 0;

    // 返回统计数据
    return NextResponse.json({
      success: true,
      data: {
        commerce,
        search: await searchReport(from, to).catch(() => null),
        overview: {
          currency,
          totalOrders,
          totalRevenue: Number(totalRevenue._sum.totalAmount || 0),
          totalUsers,
          totalProducts,
          pendingOrders,
          processingOrders,
          completedOrders,
          ordersGrowth: Number(ordersGrowth.toFixed(2)),
          usersGrowth: Number(usersGrowth.toFixed(2)),
          revenueGrowth: Number(revenueGrowth.toFixed(2)),
        },
        charts: {
          orders: ordersChartData,
          users: usersChartData,
        },
        topProducts: topProductsData,
        latestOrders,
      },
    });
  } catch (error) {
    console.error('获取数据分析失败:', error);
    const errorMessage = error instanceof Error ? error.message : '获取数据分析失败';
    return NextResponse.json(
      { 
        success: false, 
        error: '获取数据分析失败',
        details: errorMessage, 
      },
      { status: 500 },
    );
  }
}


