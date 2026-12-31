import { prisma } from '@/lib/prisma';
import { regionalError } from '../regional';
import { missingCheckoutSchema } from './checkout-availability';

// Address books stay editable during the schema rollout. Checkout independently
// requires the full market schema before it will accept any order.
export async function addressError(
  country: unknown,
  postalCode: unknown,
  phone: unknown,
) {
  const market = await prisma.marketConfig
    .findUnique({
      where: { countryCode: String(country).trim().toUpperCase() },
      select: { regionalRules: true },
    })
    .catch(error => {
      if (missingCheckoutSchema(error)) return null;
      throw error;
    });
  return regionalError(market?.regionalRules, { postalCode, phone });
}
