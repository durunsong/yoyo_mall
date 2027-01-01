import { tracked } from '@/lib/server/audit-route';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { isAdmin } from '@/lib/admin-access';
import { prisma } from '@/lib/prisma';
import { shoppingPreferences } from '@/lib/server/shopping-preferences';
import { storefrontSettings } from '@/lib/server/storefront-locale';
import { changeRelease, ReleaseError } from '@/lib/server/home-release-store';
import { revalidateHome } from '@/lib/server/revalidate';

function json(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
export async function GET() {
  const session = await auth();
  if (!session?.user?.id || !isAdmin(session.user.role)) return json({}, 403);
  const { markets } = await shoppingPreferences();
  const releases = await prisma.homeRelease.findMany({
    orderBy: { updatedAt: 'desc' },
  });
  return json({
    markets,
    releases,
    languages: (await storefrontSettings()).availableLanguages,
  });
}
async function handlePOST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || !isAdmin(session.user.role)) return json({}, 403);
  try {
    const row = await changeRelease(
      await request.json().catch(() => null),
      session.user.id,
    );
    if (row.publishedAt) await revalidateHome();
    return json(row);
  } catch (error) {
    if (error instanceof ReleaseError)
      return json({ error: error.message }, error.status);
    if (error instanceof z.ZodError)
      return json({ error: '请检查版本、市场和 UTC 起止时间' }, 400);
    throw error;
  }
}
export const POST = tracked(handlePOST, 'home');
