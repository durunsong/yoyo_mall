import { invalidatePublic } from '@/lib/server/public-cache';
/**
 * Footer联系信息管理API
 */

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { serviceLanguages } from '@/lib/server/service-copy';
import { serviceReleases } from '@/lib/server/service-releases';
import { servicePublication } from '@/lib/server/store-service';
import prisma from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    const role = (session?.user as { role?: string })?.role;
    
    if (!session || (role !== 'ADMIN' && role !== 'SUPER_ADMIN')) {
      return NextResponse.json({ error: '无权限访问' }, { status: 403 });
    }

    const contacts = await prisma.footerContact.findMany({
      orderBy: { sortOrder: 'asc' },
    });

    return NextResponse.json({ success: true, contacts, blockers: servicePublication(contacts, undefined, await serviceReleases(),'store',await serviceLanguages(prisma)).blockers });
  } catch (error) {
    console.error('获取Footer联系信息失败:', error);
    return NextResponse.json({ error: '无法核对联系信息' }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    const role = (session?.user as { role?: string })?.role;
    
    if (!session || (role !== 'ADMIN' && role !== 'SUPER_ADMIN')) {
      return NextResponse.json({ error: '无权限访问' }, { status: 403 });
    }

    const body = await request.json();
    const { type, label, labelEn, labelZh, value, icon, sortOrder, isActive } = body;

    if (!type || !label || !value) {
      return NextResponse.json({ error: '缺少必填字段' }, { status: 400 });
    }

    const contact = await prisma.footerContact.create({
      data: {
        type,
        label,
        labelEn,
        labelZh,
        value,
        icon,
        sortOrder: sortOrder || 0,
        isActive: isActive !== undefined ? isActive : true,
      },
    });

    invalidatePublic('services');
    return NextResponse.json({ success: true, contact }, { status: 201 });
  } catch (error) {
    console.error('创建Footer联系信息失败:', error);
    return NextResponse.json({ error: '创建Footer联系信息失败' }, { status: 500 });
  }
}

