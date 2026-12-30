import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { isAdmin } from '@/lib/admin-access';
import { prepareModules } from '@/lib/admin/campaign-modules';
import { homeContent } from '@/lib/server/home-content';

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || !isAdmin(session.user.role))
    return NextResponse.json({ success: false }, { status: 403 });
  const body = await request.json().catch(() => null);
  const modules = prepareModules(body?.modules);
  if (!modules) return NextResponse.json({ success: false }, { status: 400 });
  return NextResponse.json(
    { success: true, data: await homeContent(modules) },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
