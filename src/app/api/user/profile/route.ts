import { NextRequest, NextResponse } from 'next/server';
import { localeCode } from '@/lib/i18n/publication';
import { storefrontSettings } from '@/lib/server/storefront-locale';
import { auth } from '@/lib/auth';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';

// 更新个人信息的验证 schema
const updateProfileSchema = z.object({
  name: z.string().min(2, '姓名至少需要2个字符').max(50, '姓名不能超过50个字符'),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  phone: z.string().optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']).optional(),
  dateOfBirth: z.string().optional(),
  bio: z.string().max(500, '个人简介不能超过500个字符').optional(),
  location: z.string().max(100, '位置信息不能超过100个字符').optional(),
});

// 获取用户详细信息
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'UNAUTHORIZED', message: '未授权访问' },
        { status: 401 },
      );
    }

    // 获取用户详细信息，包括 profile
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        email: true,
        name: true,
        avatar: true,
        role: true,
        createdAt: true,
        updatedAt: true,
        profile: {
          select: {
            firstName: true,
            lastName: true,
            phone: true,
            gender: true,
            dateOfBirth: true,
            bio: true,
            location: true,
            locale: true,
            notificationLocale: true,
            timezone: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: 'USER_NOT_FOUND', message: '用户不存在' },
        { status: 404 },
      );
    }

    // 如果用户没有 profile，自动创建一个空的 profile
    if (!user.profile) {
      console.log('用户没有profile记录，自动创建:', session.user.id);
      
      const newProfile = await prisma.userProfile.upsert({
        where: { userId: session.user.id },
        update: {},
        create: {
          userId: session.user.id,
          firstName: '',
          lastName: '',
          phone: '',
          bio: '',
          location: '',
          locale: 'zh-CN',
          timezone: 'Asia/Shanghai',
        },
        select: {
          firstName: true,
          lastName: true,
          phone: true,
          gender: true,
          dateOfBirth: true,
          bio: true,
          location: true,
          locale: true,
          notificationLocale: true,
          timezone: true,
        },
      });

      // 将新创建的 profile 添加到返回的用户数据中
      return NextResponse.json({
        ...user,
        profile: newProfile,
      });
    }

    return NextResponse.json(user);

  } catch (error) {
    console.error('获取用户信息错误:', error);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: '服务器内部错误' },
      { status: 500 },
    );
  }
}

// 更新用户信息
export async function PUT(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'UNAUTHORIZED', message: '未授权访问' },
        { status: 401 },
      );
    }

    const body = await request.json();
    
    // 验证请求数据
    const validatedData = updateProfileSchema.parse(body);

    // 更新用户基本信息（不联表返回，避免访问未迁移的字段）
    await prisma.user.update({
      where: { id: session.user.id },
      data: {
        name: validatedData.name,
      },
    });

    // 更新或创建用户详细信息
    const profileData = {
      firstName: validatedData.firstName || '',
      lastName: validatedData.lastName || '',
      phone: validatedData.phone || '',
      gender: validatedData.gender || null,
      dateOfBirth: validatedData.dateOfBirth ? new Date(validatedData.dateOfBirth) : null,
      bio: validatedData.bio || '',
      location: validatedData.location || '',
    };

    await prisma.userProfile.upsert({
      where: { userId: session.user.id },
      update: profileData,
      create: {
        userId: session.user.id,
        ...profileData,
      },
      select: {
        userId: true,
      },
    });

    console.log('用户信息更新成功:', {
      userId: session.user.id,
      name: validatedData.name,
    });

    return NextResponse.json({
      success: true,
      message: '个人信息更新成功',
    });

  } catch (error) {
    console.error('更新用户信息错误:', error);

    // Zod 验证错误
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          error: 'VALIDATION_ERROR',
          message: '请求数据无效',
          details: error.errors,
        },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: '服务器内部错误' },
      { status: 500 },
    );
  }
}

// A profile's legacy locale is not an explicit choice for order messages.
export async function PATCH(request: NextRequest) {
  const userId = (await auth())?.user?.id;
  if (!userId) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  const parsed = z.object({ notificationLocale: localeCode.nullable() })
    .strict().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_LOCALE' }, { status: 400 });
  const { notificationLocale } = parsed.data;
  if (notificationLocale) {
    // A store without a settings row uses the built-in two-language directory.
    const settings = await storefrontSettings();
    if (!(settings.availableLanguages ?? ['zh-CN', 'en-US']).includes(notificationLocale)) return NextResponse.json({ error: 'INVALID_LOCALE' }, { status: 400 });
  }
  const profile = await prisma.userProfile.upsert({
    where: { userId },
    create: { userId, notificationLocale },
    update: { notificationLocale },
    select: { notificationLocale: true },
  });
  return NextResponse.json(profile);
}
