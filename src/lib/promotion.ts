import { z } from 'zod';
import { isCheckoutAmount } from './payments/stripe-transition';
const copy = z
  .object({
    title: z.string().trim().min(1).max(100),
    description: z.string().trim().min(1).max(500),
    tag: z.string().trim().min(1).max(32),
  })
  .strict();
export const promotion = z
  .object({
    products: z
      .array(z.string().min(1).max(128))
      .min(1)
      .max(100)
      .refine(ids => new Set(ids).size === ids.length),
    'zh-CN': copy,
    'en-US': copy,
  })
  .strict();
const amount = z.number().min(0).max(99999999.99);
export const campaign = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,40}$/),
    marketId: z.string().min(1),
    currency: z.string().regex(/^[A-Z]{3}$/),
    type: z.enum(['PERCENTAGE', 'FIXED_AMOUNT', 'FREE_SHIPPING']),
    value: amount,
    minimumAmount: amount,
    usageLimit: z.number().int().positive().max(2147483647),
    isActive: z.boolean(),
    startsAt: z.string().datetime(),
    expiresAt: z.string().datetime(),
    promotion,
    updatedAt: z.string().datetime().nullable(),
  })
  .strict()
  .refine(
    c =>
      Date.parse(c.startsAt) < Date.parse(c.expiresAt) &&
      isCheckoutAmount(c.minimumAmount, c.currency) &&
      (c.type === 'FREE_SHIPPING'
        ? c.value === 0
        : c.value > 0 &&
          (c.type === 'PERCENTAGE'
            ? c.value <= 100 && isCheckoutAmount(c.value, 'USD')
            : isCheckoutAmount(c.value, c.currency))),
  );
export type Campaign = z.infer<typeof campaign>;
