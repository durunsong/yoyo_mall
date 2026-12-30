import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { shoppingPreferences } from '@/lib/server/shopping-preferences';
import { storefrontSettings } from '@/lib/server/storefront-locale';
import { preferenceKeys } from '@/lib/shopping-preferences';
const edit = z
  .object({
    owner: z.string().nullable(),
    previous: z.string(),
    locale: z.enum(['en-US', 'zh-CN']),
    country: z.string().regex(/^[A-Z]{2}$/),
    currency: z.string().regex(/^[A-Z]{3}$/),
    revision: z.number().int().nonnegative(),
  })
  .strict();
const fail = (error: string, status = 400) =>
  NextResponse.json({ error }, { status });
export async function GET() {
  try {
    return NextResponse.json(await shoppingPreferences(), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch {
    return fail('UNAVAILABLE', 503);
  }
}
export async function PUT(request: Request) {
  const parsed = edit.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('INVALID_SELECTION');
  const { owner, previous, country, currency, locale, revision } = parsed.data;
  try {
    const current = await shoppingPreferences();
    if (owner !== current.owner || previous !== current.previous)
      return fail('STALE_SELECTION', 409);
    const market = current.markets.find(m => m.country === country);
    if (!market || market.revision !== revision)
      return fail('STALE_MARKET', 409);
    const { availableLanguages } = await storefrontSettings();
    if (
      !market.currencies.includes(currency) ||
      !(availableLanguages ?? ['en-US', 'zh-CN']).includes(locale)
    )
      return fail('INVALID_SELECTION');
    // B6 must replace this guard with a confirmed, server-priced cart review.
    if (
      owner &&
      (country !== current.country || currency !== current.currency) &&
      (await prisma.cartItem.findFirst({
        where: { userId: owner },
        select: { id: true },
      }))
    )
      return fail('CART_REVIEW', 409);
    const keys = preferenceKeys(owner);
    const response = NextResponse.json({ country, currency, locale });
    const options = {
      path: '/',
      sameSite: 'lax',
      maxAge: 31536000,
      secure: new URL(request.url).protocol === 'https:',
    } as const;
    response.cookies.set(keys.market, `${country}.${currency}`, {
      ...options,
      httpOnly: true,
    });
    response.cookies.set(keys.locale, locale, options);
    return response;
  } catch {
    return fail('UNAVAILABLE', 503);
  }
}
