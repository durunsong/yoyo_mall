import { tracked } from '@/lib/server/audit-route';
import { audit } from '@/lib/server/admin-audit';
/**
 * 系统设置API
 * GET - 获取系统设置
 * PUT - 更新系统设置（支持部分更新）
 */

import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { SUPPORTED_CURRENCIES } from '@/lib/payments/stripe-transition';
import { prisma } from '@/lib/prisma';
import { storefrontFields } from '@/lib/server/storefront-fields';
import {
  directory,
  hasFieldValue,
  languageEntries,
  legacyLocale,
  validDirectory,
} from '@/lib/i18n/publication';
import { hasDictionaries } from '@/lib/server/translations';
import { requireAdmin } from '@/lib/authz';
import {
  defaultProductDetailConfig,
  normalizeProductDetailConfig,
  sanitizeProductDetailConfigForStorage,
} from '@/lib/config/product-detail';

/**
 * GET /api/admin/settings
 * 获取系统设置
 */
export async function GET(request: NextRequest) {
  try {
    // 验证管理员权限
    await requireAdmin();

    // 检查 Prisma 是否正确初始化
    if (!prisma || !prisma.systemSettings) {
      console.error(
        'Prisma client not properly initialized or SystemSettings model not found',
      );
      return NextResponse.json(
        {
          success: false,
          error:
            'Database client not properly initialized. Please restart the server after running: npx prisma generate',
        },
        { status: 500 },
      );
    }

    const { settings: select } = await storefrontFields();
    if (!select.languageDirectory) {
      const data = await prisma.systemSettings.findUnique({
        where: { id: 'global' },
        select,
      });
      return NextResponse.json({ success: true, readOnly: true, data });
    }

    // 获取系统设置，如果不存在则使用默认值
    let settings = await prisma.systemSettings.findUnique({
      where: { id: 'global' },
    });

    // 如果设置不存在，创建默认设置
    if (!settings) {
      settings = await prisma.systemSettings.create({
        data: {
          id: 'global',
          siteName: 'Yobuy',
          siteDescription: '您的跨境电商平台',
          siteUrl: null,
          contactEmail: null,
          contactPhone: null,
          defaultLanguage: 'en-US',
          defaultCurrency: 'CNY',
          productDetailConfig: JSON.parse(
            JSON.stringify(defaultProductDetailConfig),
          ),
        },
      });
    }

    const normalizedConfig = normalizeProductDetailConfig(
      settings.productDetailConfig,
    );

    return NextResponse.json({
      success: true,
      data: {
        ...settings,
        productDetailConfig: normalizedConfig,
      },
    });
  } catch (error: any) {
    console.error('获取系统设置失败:', error);

    const status = error.status || 500;
    const message = error.message || '获取系统设置失败';

    return NextResponse.json(
      {
        success: false,
        error: message,
      },
      { status },
    );
  }
}

/**
 * PUT /api/admin/settings
 * 更新系统设置（支持部分更新）
 */
async function handlePUT(request: NextRequest) {
  try {
    // 验证管理员权限
    const session = await requireAdmin();

    const body = await request.json();

    // 验证必填字段（如果提供的话）
    if (!(await storefrontFields()).settings.languageDirectory) {
      return NextResponse.json(
        { success: false, error: '设置暂为只读，请先完成数据库升级' },
        { status: 503 },
      );
    }
    if (body.siteName !== undefined && !hasFieldValue(body.siteName)) {
      return NextResponse.json(
        {
          success: false,
          error: '网站名称不能为空',
        },
        { status: 400 },
      );
    }

    // 构建更新数据对象（只更新提供的字段）
    const updateData: any = {};

    // 网站基本信息
    if (body.siteName !== undefined) updateData.siteName = body.siteName;
    if (body.siteDescription !== undefined)
      updateData.siteDescription = body.siteDescription || null;
    if (body.siteUrl !== undefined) updateData.siteUrl = body.siteUrl || null;
    if (body.contactEmail !== undefined)
      updateData.contactEmail = body.contactEmail || null;
    if (body.contactPhone !== undefined)
      updateData.contactPhone = body.contactPhone || null;
    const where: { id: string; updatedAt?: Date } = { id: 'global' };
    if (
      body.languageDirectory !== undefined ||
      body.defaultLanguage !== undefined
    ) {
      let entries = body.languageDirectory;
      if (entries === undefined) {
        // Older clients submit only the default. Reject a stale edit rather than
        // restoring a language another admin just disabled.
        const current = await prisma.systemSettings.findUnique({
          where: { id: 'global' },
          select: { languageDirectory: true, updatedAt: true },
        });
        entries = directory(current?.languageDirectory).entries;
        where.updatedAt = current?.updatedAt ?? new Date(0);
      }
      if (
        !(await validDirectory(entries, body.defaultLanguage, hasDictionaries))
      ) {
        return NextResponse.json(
          {
            success: false,
            error: '请检查语言代码、来源、回退循环、默认语言及已发布语言的完整词典',
          },
          { status: 400 },
        );
      }
      // One statement persists the ordered directory and its sole default.
      if (body.languageDirectory !== undefined) {
        if (
          typeof body.updatedAt !== 'string' ||
          !Number.isFinite(Date.parse(body.updatedAt))
        ) {
          return NextResponse.json(
            { success: false, error: '缺少设置版本，请刷新后重试' },
            { status: 409 },
          );
        }
        where.updatedAt = new Date(body.updatedAt);
        updateData.languageDirectory = languageEntries.parse(entries);
      }
      updateData.defaultLanguage = legacyLocale(body.defaultLanguage);
    }
    if (body.defaultCurrency !== undefined) {
      if (
        typeof body.defaultCurrency !== 'string' ||
        !Object.hasOwn(SUPPORTED_CURRENCIES, body.defaultCurrency)
      ) {
        return NextResponse.json(
          { success: false, error: '不支持该币种' },
          { status: 400 },
        );
      }
      updateData.defaultCurrency = body.defaultCurrency;
    }

    // 支付设置
    if (body.stripeEnabled !== undefined)
      updateData.stripeEnabled = body.stripeEnabled;
    if (body.stripePublicKey !== undefined)
      updateData.stripePublicKey = body.stripePublicKey || null;
    if (body.stripeSecretKey !== undefined)
      updateData.stripeSecretKey = body.stripeSecretKey || null;
    // 支付宝和微信支付尚未接入完整的支付、回调与退款链路，禁止后台误启用。
    if (body.alipayEnabled !== undefined) updateData.alipayEnabled = false;
    if (body.alipayAppId !== undefined)
      updateData.alipayAppId = body.alipayAppId || null;
    if (body.alipayPrivateKey !== undefined)
      updateData.alipayPrivateKey = body.alipayPrivateKey || null;
    if (body.wechatPayEnabled !== undefined)
      updateData.wechatPayEnabled = false;
    if (body.wechatPayMchId !== undefined)
      updateData.wechatPayMchId = body.wechatPayMchId || null;
    if (body.wechatPayApiKey !== undefined)
      updateData.wechatPayApiKey = body.wechatPayApiKey || null;

    // 邮件设置
    if (body.smtpHost !== undefined)
      updateData.smtpHost = body.smtpHost || null;
    if (body.smtpPort !== undefined)
      updateData.smtpPort = body.smtpPort ? parseInt(body.smtpPort) : null;
    if (body.smtpUser !== undefined)
      updateData.smtpUser = body.smtpUser || null;
    if (body.smtpPassword !== undefined)
      updateData.smtpPassword = body.smtpPassword || null;
    if (body.smtpSecure !== undefined) updateData.smtpSecure = body.smtpSecure;
    if (body.emailFrom !== undefined)
      updateData.emailFrom = body.emailFrom || null;
    if (body.emailFromName !== undefined)
      updateData.emailFromName = body.emailFromName || null;

    // 通知设置
    if (body.orderNotifications !== undefined)
      updateData.orderNotifications = body.orderNotifications;
    if (body.userNotifications !== undefined)
      updateData.userNotifications = body.userNotifications;
    if (body.inventoryAlerts !== undefined)
      updateData.inventoryAlerts = body.inventoryAlerts;
    if (body.emailNotifications !== undefined)
      updateData.emailNotifications = body.emailNotifications;
    if (body.smsNotifications !== undefined)
      updateData.smsNotifications = body.smsNotifications;

    if (body.productDetailConfig !== undefined) {
      updateData.productDetailConfig = sanitizeProductDetailConfigForStorage(
        body.productDetailConfig,
      );
    }

    // 更新或创建系统设置
    const save = (db: Prisma.TransactionClient) =>
      db.systemSettings.upsert({
        where,
        update: updateData,
        create: {
          id: 'global',
          siteName: body.siteName || 'Yobuy',
          siteDescription: body.siteDescription || null,
          siteUrl: body.siteUrl || null,
          contactEmail: body.contactEmail || null,
          contactPhone: body.contactPhone || null,
          defaultLanguage: legacyLocale(body.defaultLanguage) || 'en-US',
          defaultCurrency: body.defaultCurrency || 'CNY',
          productDetailConfig: updateData.productDetailConfig
            ? updateData.productDetailConfig
            : JSON.parse(JSON.stringify(defaultProductDetailConfig)),
          ...updateData,
        },
      });

    const settings = await prisma.$transaction(
      async db => {
        const previous =
          body.defaultCurrency === undefined
            ? null
            : await db.systemSettings.findUnique({
                where: { id: 'global' },
                select: { defaultCurrency: true },
              });
        const updated = await save(db);
        await audit(
          db,
          session.user.id,
          body.languageDirectory !== undefined ||
            body.defaultLanguage !== undefined
            ? 'languages'
            : 'settings',
          'global',
          updated.updatedAt.toISOString(),
        );
        if (
          body.defaultCurrency !== undefined &&
          previous?.defaultCurrency !== updated.defaultCurrency
        ) {
          await db.marketChange.create({
            data: {
              action: 'baseCurrency',
              operator: session.user.id,
              details: {
                from: previous?.defaultCurrency ?? null,
                to: updated.defaultCurrency,
              },
            },
          });
        }
        return updated;
      },
      { isolationLevel: 'Serializable' },
    );

    return NextResponse.json({
      success: true,
      data: {
        ...settings,
        productDetailConfig: normalizeProductDetailConfig(
          settings.productDetailConfig,
        ),
      },
      message: '系统设置已保存',
    });
  } catch (error: any) {
    if (
      error.code === 'P2002' ||
      error.code === 'P2025' ||
      error.code === 'P2034'
    ) {
      return NextResponse.json(
        { success: false, error: '设置已变化，请刷新后重试' },
        { status: 409 },
      );
    }

    const status = error.status || 500;
    const message = error.status ? error.message : '保存系统设置失败';

    return NextResponse.json(
      {
        success: false,
        error: message,
      },
      { status },
    );
  }
}
export const PUT = tracked(handlePUT, 'settings');
