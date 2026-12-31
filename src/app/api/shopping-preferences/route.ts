import { localeCode } from '@/lib/i18n/publication';
import { draftSchema } from '@/lib/cart/guest';
import { writeCart } from '@/lib/cart/write';
import { reviewCart } from '@/lib/server/cart-review';
import type { Prisma } from '@prisma/client';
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
    draft: draftSchema.optional(),
    preview: z.boolean().optional(),
    version: z.string().length(64).optional(),
    couponCode: z.string().trim().min(1).max(255).optional(),
    locale: localeCode,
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
      (market.languages && !market.languages.includes(locale)) ||
      !(availableLanguages ?? ['en-US', 'zh-CN']).includes(locale)
    )
      return fail('INVALID_SELECTION');
    const { preview, version, draft } = parsed.data;
    if (owner && draft) return fail('INVALID_DRAFT');
    const apply = async (db: Prisma.TransactionClient) => {
      const changed =
        country !== current.country || currency !== current.currency;
      let couponError: string | undefined;
      if (changed || preview || version || previous === '') {
        const result = await reviewCart(db, parsed.data);
        if (!result) return fail('STALE_MARKET', 409);
        if (preview) return NextResponse.json(result);
        const needsReview = result.lines.some(
          line =>
            changed ||
            line.price !== line.before ||
            line.currency !== line.beforeCurrency ||
            line.unavailable,
        );
        if ((needsReview || version) && version !== result.version)
          return fail('CART_REVIEW', 409);
        couponError = result.couponError;
      }
      const keys = preferenceKeys(owner);
      const response = NextResponse.json({
        country,
        currency,
        locale,
        couponError,
      });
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
    };
    return await (owner ? writeCart(owner, apply) : prisma.$transaction(apply));
  } catch {
    return fail('UNAVAILABLE', 503);
  }
}
