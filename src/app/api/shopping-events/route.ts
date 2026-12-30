import { liveOffer } from '@/lib/server/visit-dimensions';
import { preferenceKeys } from '@/lib/shopping-preferences';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { metrics } from '@/lib/funnel';
import { enabled, eventKey } from '@/lib/server/funnel';
const cookie = 'shopping_visit';
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const event = z
  .object({
    kind: z.enum(['exposure', 'detail', 'variant', 'add', 'checkout']),
    locale: z.enum(['en-US', 'zh-CN']).optional(),
    campaign: z
      .string()
      .regex(/^[A-Z0-9_-]{3,40}$/)
      .optional(),
    source: z.enum(['list', 'detail', 'checkout', 'home', 'deals', 'other']),
    currency: z.string().regex(/^[A-Z]{3}$/),
    market: z.string().regex(/^(GLOBAL|[A-Z]{2})$/),
    device: z.enum(['mobile', 'desktop']),
    productId: id.optional(),
    variantId: id.optional(),
    attempt: z.string().uuid().optional(),
    action: z.string().uuid().optional(),
  })
  .strict();
const response = (status: number) => new NextResponse(null, { status });
export async function POST(req: NextRequest) {
  if (!enabled()) return response(404);
  if (
    req.headers.get('sec-fetch-site') === 'cross-site' ||
    !req.headers.get('content-type')?.startsWith('application/json')
  )
    return response(403);
  try {
    const body = await req.json().catch(() => null);
    if (
      z
        .object({
          consent: z.literal(true),
          search: z.literal(true).optional(),
        })
        .strict()
        .safeParse(body).success
    ) {
      const visit = await prisma.shoppingVisit.create({
        data: {
          expiresAt: new Date(Date.now() + 86400000),
          searchConsent: body.search === true,
        },
      });
      const res = response(204);
      res.cookies.set(cookie, visit.id, {
        httpOnly: true,
        sameSite: 'lax',
        secure: req.nextUrl.protocol === 'https:',
        path: '/',
        maxAge: 86400,
      });
      return res;
    }
    const visitId = req.cookies.get(cookie)?.value;
    if (
      !visitId ||
      !(await prisma.shoppingVisit.findFirst({
        where: {
          id: visitId,
          expiresAt: { gt: new Date() },
          ...(['search', 'result-click'].includes(body?.kind)
            ? { searchConsent: true }
            : {}),
        },
      }))
    )
      return response(403);
    if (body?.kind === 'search' || body?.kind === 'result-click') {
      const { acceptSearch } = await import('@/lib/server/search-outcomes');
      return response(await acceptSearch(visitId, body));
    }
    const parsed = event.safeParse(body);
    if (!parsed.success) return response(400);
    const { action, ...row } = parsed.data;
    const owner = (await auth())?.user?.id ?? null;
    const saved = req.cookies.get(preferenceKeys(owner).market)?.value;
    const [country, denomination, extra] = saved?.split('.') ?? [];
    let confirmed = false;
    if (
      country &&
      !extra &&
      denomination === row.currency &&
      /^[A-Z]{2}$/.test(country)
    ) {
      const market = await prisma.marketConfig.findUnique({
        where: { countryCode: country },
        select: { allowedCurrencies: true, currency: true },
      });
      if (
        market &&
        (market.allowedCurrencies.length
          ? market.allowedCurrencies
          : [market.currency]
        ).includes(row.currency)
      ) {
        row.market = country;
        confirmed = true;
      }
    }
    row.campaign =
      (await liveOffer(row.campaign, row.market, row.currency)) ?? undefined;
    if (row.kind === 'checkout' ? !row.attempt : !row.productId)
      return response(400);
    if (
      (row.kind === 'variant' && !row.variantId) ||
      (row.kind === 'add' && !action)
    )
      return response(400);
    if (row.kind === 'checkout' && (row.productId || row.variantId || action))
      return response(400);
    if (row.kind !== 'checkout' && row.attempt) return response(400);
    if (
      row.productId &&
      !(await prisma.product.findFirst({
        where: {
          id: row.productId,
          currency: confirmed ? undefined : row.currency,
          ...(row.variantId
            ? { variants: { some: { id: row.variantId } } }
            : {}),
        },
        select: { id: true },
      }))
    )
      return response(400);
    const key = eventKey(
      visitId,
      row.kind,
      row.currency,
      row.market,
      row.productId,
      row.variantId,
      row.kind === 'add'
        ? action
        : row.kind === 'checkout'
          ? row.attempt
          : null,
    );
    await prisma.shoppingEvent.createMany({
      data: [{ ...row, key, visitId }],
      skipDuplicates: true,
    });
    return response(204);
  } catch {
    return response(503);
  }
}
export async function DELETE(req: NextRequest) {
  const id = req.cookies.get(cookie)?.value;
  if (id) await prisma.shoppingVisit.deleteMany({ where: { id } });
  const res = response(204);
  res.cookies.delete(cookie);
  return res;
}
export async function GET(request: NextRequest) {
  if (!enabled()) return response(404);
  const session = await auth();
  if (
    !session?.user?.id ||
    !['ADMIN', 'SUPER_ADMIN'].includes(session.user.role ?? '')
  )
    return response(403);
  const from = new Date(request.nextUrl.searchParams.get('from') ?? '');
  const to = new Date(request.nextUrl.searchParams.get('to') ?? '');
  if (!(from < to) || +to - +from > 366 * 86400000) return response(400);
  const rows = await prisma.shoppingEvent.findMany({
    where: { at: { gte: from, lt: to } },
    select: {
      visitId: true,
      kind: true,
      productId: true,
      market: true,
      currency: true,
      attempt: true,
      at: true,
    },
  });
  return NextResponse.json(
    { from, to, groups: metrics(rows) },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
