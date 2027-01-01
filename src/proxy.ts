import { currentRole, rejected } from '@/lib/server/admin-audit';
import { preferenceKeys } from '@/lib/shopping-preferences';
import { resolveCatalogPath } from '@/lib/server/catalog-path';
import { getSystemSettings } from '@/lib/server/system-settings';
import { legacyLocale } from '@/lib/i18n/publication';
import { catalogPath, isLocale, resolveLocale } from '@/lib/i18n/locale';
import { canonicalPrivatePath } from '@/lib/navigation/private-path';
import { NextResponse, type NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';

import { isAdmin } from '@/lib/admin-access';

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const canonical = canonicalPrivatePath(pathname);
  if (canonical) {
    const url = request.nextUrl.clone();
    url.pathname = canonical;
    return NextResponse.redirect(url);
  }
  const privatePage =
    /^\/(account|checkout|cart|payment|orders|wishlist|admin)(?:\/|$)/.test(
      pathname,
    );
  if (privatePage && !pathname.startsWith('/admin')) return hiddenPage(request);
  const route =
    privatePage || pathname.startsWith('/api/')
      ? null
      : /^\/(?:((?!(?:products|categories|pages|deals|help|support|shipping|returns|contact|privacy|terms|faq)(?:\/|$))[^/]+)\/)?(products|categories|pages|deals|help|support|shipping|returns|contact|privacy|terms|faq)(?:\/([^/]+))?$/.exec(
          pathname,
        );
  const home = pathname.slice(1);
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (
    route ||
    (home !== 'faq' &&
      home !== 'api' &&
      /^(?:[a-z]{2,3}|[a-zA-Z]+-[a-zA-Z-]+)$/.test(home))
  ) {
    const requested = route
      ? (route[1] ?? legacyLocale(searchParams.get('lang') ?? undefined))
      : home;
    const headers = {
      'Cache-Control': 'no-store',
      'Content-Type': 'text/html; charset=utf-8',
      'X-Robots-Tag': 'noindex',
    };
    let zh = requested === 'zh-CN';
    const missing = () =>
      new NextResponse(
        zh ? '商品或分类不存在或已下架' : 'Product or category unavailable',
        { status: 404, headers },
      );
    try {
      const settings = await getSystemSettings({ requireDirectory: true });
      if (
        (!route || route[1]) &&
        !isLocale(requested) &&
        !isLocale(requested, settings.availableLanguages)
      )
        return missing();
      const user = secret
        ? await getToken({
            req: request,
            secret,
            secureCookie: request.cookies.has('__Secure-authjs.session-token'),
          })
        : null;
      const keys = preferenceKeys(
        typeof user?.id === 'string' ? user.id : null,
      );
      const effective = resolveLocale(
        requested,
        legacyLocale(
          request.cookies.get(keys.locale)?.value ??
            request.cookies.get('locale')?.value,
        ),
        settings.defaultLanguage,
        settings.availableLanguages,
      );
      zh = effective === 'zh-CN';
      const url = request.nextUrl.clone();
      if (isLocale(requested) && requested !== effective) {
        if (!route) url.pathname = `/${effective}`;
        else if (route[1])
          url.pathname = pathname.replace(`/${route[1]}/`, `/${effective}/`);
        else url.searchParams.set('lang', effective);
        return NextResponse.redirect(url);
      }
      const forwarded = new Headers(request.headers);
      forwarded.delete('x-storefront-home');
      forwarded.delete('x-storefront-resource');
      if (isLocale(requested, settings.availableLanguages))
        forwarded.set('x-storefront-home', effective);
      const init = { request: { headers: forwarded } };
      if (route?.[2] && route[2] !== 'products' && route[2] !== 'categories')
        return NextResponse.next(init);
      if (route) {
        const kind = route[2] === 'products' ? 'products' : 'categories';
        if (route[3]) {
          let segment;
          try {
            segment = decodeURIComponent(route[3]);
          } catch {
            return missing();
          }
          const country = request.cookies.get(keys.market)?.value.split('.')[0];
          const row = await resolveCatalogPath(
            kind,
            segment,
            effective,
            country,
          );
          if (!row) return missing();
          if (
            (!route[1] && kind === 'categories') ||
            (route[1] &&
              row.path !== pathname &&
              segment !== row.slug &&
              row.path !== catalogPath(effective, kind, { id: segment }))
          ) {
            url.pathname = row.path;
            url.searchParams.delete('lang');
            return NextResponse.redirect(url);
          }
          forwarded.set(
            'x-storefront-resource',
            encodeURIComponent(kind === 'products' ? row.id : row.slug),
          );
        }
        return NextResponse.next(init);
      }
      const response = NextResponse.next(init);
      // Keep the historic explicit home visit. Neither catalog URLs nor speculative reads persist a choice.
      if (
        request.headers.get('sec-fetch-dest') === 'document' &&
        !request.headers.has('rsc') &&
        !request.headers.has('next-router-prefetch') &&
        ![
          request.headers.get('purpose'),
          request.headers.get('sec-purpose'),
        ].some(v => v?.includes('prefetch'))
      ) {
        response.cookies.set(keys.locale, effective, {
          path: '/',
          sameSite: 'lax',
          maxAge: 31536000,
        });
      }
      return response;
    } catch {
      const label = zh
        ? '暂时无法加载，请重试'
        : 'Temporarily unavailable. Retry';
      return new NextResponse(
        `<!doctype html><html lang="${zh ? 'zh-CN' : 'en-US'}"><title>${label}</title><main><a href="">${label}</a></main></html>`,
        { status: 503, headers: { ...headers, 'Retry-After': '30' } },
      );
    }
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

  return isAdminPage ? hiddenPage(request) : NextResponse.next();
}

function hiddenPage(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set('x-private-page', '1');
  const result = NextResponse.next({ request: { headers } });
  result.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return result;
}

export const config = {
  matcher: [
    '/:locale/deals',
    '/:locale/pages/:slug',
    '/:locale/:service(help|support|shipping|returns|contact|privacy|terms|faq)',
    '/:locale/help',
    '/:locale/support',
    '/:locale/shipping',
    '/:locale/returns',
    '/:locale/contact',
    '/:locale/privacy',
    '/:locale/terms',
    '/:locale/faq',
    '/:section(account|checkout|cart|payment|orders|wishlist)/:path*',
    '/:locale/:section(account|checkout|cart|payment|orders|wishlist)',
    '/:locale/:section(account|checkout|cart|payment|orders|wishlist)/:path*',
    '/pages/:slug',
    '/deals',
    '/products/:id?',
    '/categories/:id?',
    '/:locale/products/:id?',
    '/:locale/categories/:id?',
    '/:locale([a-z]{2,3}|[a-zA-Z]+-[a-zA-Z-]+)',
    '/admin/:path*',
    '/api/admin/:path*',
    '/api/announcements/:path*',
  ],
};
