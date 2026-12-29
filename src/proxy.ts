import { isLocale } from '@/lib/i18n/locale';
import { NextResponse, type NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';

function isAdminRole(role?: string | null) {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const home = pathname.slice(1);
  if (isLocale(home)) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-storefront-home', home);
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    if (!request.headers.has('next-router-prefetch') && request.headers.get('purpose') !== 'prefetch') {
      response.cookies.set('locale', home, { path: '/', sameSite: 'lax', maxAge: 31536000 });
    }
    return response;
  }
  const isAdminPage = pathname.startsWith('/admin');
  const isAdminApi = pathname.startsWith('/api/admin');

  if (pathname === '/api/admin/create-admin') {
    return NextResponse.next();
  }

  if (!isAdminPage && !isAdminApi) {
    return NextResponse.next();
  }

  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });

  if (!token) {
    if (isAdminApi) {
      return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = '/_not-found';
    return NextResponse.rewrite(url);
  }

  const role = (token as unknown as { role?: string }).role;
  if (!isAdminRole(role)) {
    if (isAdminApi) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }
    const url = request.nextUrl.clone();
    url.pathname = '/_not-found';
    return NextResponse.rewrite(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/en-US', '/zh-CN', '/admin/:path*', '/api/admin/:path*'],
};
