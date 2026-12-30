import { currentRole, rejected } from '@/lib/server/admin-audit';
import { preferenceKeys } from '@/lib/shopping-preferences';
import { prisma } from '@/lib/prisma';
import { getSystemSettings } from '@/lib/server/system-settings';
import { legacyLocale } from '@/lib/i18n/publication';
import { isLocale, resolveLocale } from '@/lib/i18n/locale';
import { NextResponse, type NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';

import { isAdmin } from '@/lib/admin-access';

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const detail = pathname.startsWith('/products/');
  const home = detail
    ? request.nextUrl.searchParams.get('lang')
    : pathname.slice(1);
  let settings;
  if (detail || isLocale(home)) {
    try {
      settings = await getSystemSettings({ requireDirectory: true });
    } catch {
      return new NextResponse('Service temporarily unavailable', {
        status: 503,
        headers: {
          'Cache-Control': 'no-store',
          'Retry-After': '30',
          'X-Robots-Tag': 'noindex',
        },
      });
    }
  }
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  const user =
    secret && (detail || isLocale(home))
      ? await getToken({
          req: request,
          secret,
          secureCookie: request.cookies.has('__Secure-authjs.session-token'),
        })
      : null;
  const key = preferenceKeys(
    typeof user?.id === 'string' ? user.id : null,
  ).locale;
  const effective = resolveLocale(
    home ?? undefined,
    legacyLocale(
      request.cookies.get(key)?.value ?? request.cookies.get('locale')?.value,
    ),
    settings?.defaultLanguage,
    settings?.availableLanguages,
  );
  // The root loading boundary streams a 200 before page-level notFound().
  // Check document status before streaming; metadata and content share a request-scoped read.
  if (detail && !request.headers.has('rsc')) {
    const zh = effective === 'zh-CN';
    const headers = {
      'Cache-Control': 'no-store',
      'Content-Type': 'text/html; charset=utf-8',
      'X-Robots-Tag': 'noindex',
    };
    let id: string;
    try {
      id = decodeURIComponent(pathname.slice('/products/'.length));
    } catch {
      return new NextResponse(null, { status: 404, headers });
    }
    try {
      const product = await prisma.product.findUnique({
        where: { id, status: 'PUBLISHED' },
        select: { id: true },
      });
      if (!product)
        return new NextResponse(
          zh ? '商品不存在或已下架' : 'Product unavailable',
          { status: 404, headers },
        );
    } catch {
      const label = zh
        ? '暂时无法加载商品，请重试'
        : 'Product temporarily unavailable. Retry';
      return new NextResponse(
        `<!doctype html><html lang="${zh ? 'zh-CN' : 'en-US'}"><title>${label}</title><main><a href="">${label}</a></main></html>`,
        { status: 503, headers },
      );
    }
  }
  if (isLocale(home)) {
    if (effective !== home) {
      const url = request.nextUrl.clone();
      if (detail) url.searchParams.set('lang', effective);
      else url.pathname = `/${effective}`;
      return NextResponse.redirect(url);
    }
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-storefront-home', home);
    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    if (
      !request.headers.has('next-router-prefetch') &&
      request.headers.get('purpose') !== 'prefetch'
    ) {
      response.cookies.set(key, home, {
        path: '/',
        sameSite: 'lax',
        maxAge: 31536000,
      });
    }
    return response;
  }
  const isAdminPage = pathname.startsWith('/admin');
  const privateAnnouncement =
    pathname.startsWith('/api/announcements') &&
    (request.method !== 'GET' ||
      request.nextUrl.searchParams.has('manage') ||
      !['/api/announcements', '/api/announcements/config'].includes(pathname));
  const isAdminApi = pathname.startsWith('/api/admin') || privateAnnouncement;

  if (
    process.env.NODE_ENV === 'development' &&
    pathname === '/api/admin/create-admin'
  ) {
    return NextResponse.next();
  }

  if (!isAdminPage && !isAdminApi) {
    return NextResponse.next();
  }

  const token = await getToken({
    req: request,
    secret,
    secureCookie: request.cookies.has('__Secure-authjs.session-token'),
  });

  if (!token) {
    if (isAdminApi) {
      return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = '/_not-found';
    return NextResponse.rewrite(url);
  }

  const role = (token as unknown as { role?: string }).role;
  const actor = typeof token.id === 'string' ? token.id : null;
  if (!actor || !role || !isAdmin(await currentRole(actor, role))) {
    if (actor && isAdminApi) await rejected(request, actor, 403);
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
  matcher: [
    '/products/:id',
    '/en-US',
    '/zh-CN',
    '/admin/:path*',
    '/api/admin/:path*',
    '/api/announcements/:path*',
  ],
};
