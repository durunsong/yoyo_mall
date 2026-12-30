import { cache } from 'react';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';
import { deliverable } from '@/lib/shipping-address';
import {
  chooseMarket,
  preferenceKeys,
  type ShoppingPreferences,
} from '@/lib/shopping-preferences';
import { eligibleCurrency, marketOptions } from './sales-market';
import { storefrontOwner, storefrontSettings } from './storefront-locale';

export const storedMarket = cache(async () => {
  const [owner, jar] = await Promise.all([storefrontOwner(), cookies()]);
  return jar.get(preferenceKeys(owner).market)?.value ?? '';
});

export const shoppingPreferences = cache(
  async (): Promise<ShoppingPreferences> => {
    const [owner, settings, previous, rows] = await Promise.all([
      storefrontOwner(),
      storefrontSettings(),
      storedMarket(),
      prisma.marketConfig.findMany({
        where: deliverable,
        include: { shippingZones: { where: { enabled: true } } },
        orderBy: { countryCode: 'asc' },
      }),
    ]);
    const markets = rows
      .map(m => {
        const { preferred, currencies } = marketOptions(m);
        return {
          country: m.countryCode,
          name: m.countryName,
          preferred,
          currencies: currencies.filter(c => eligibleCurrency(m, c)),
          revision: m.salesRevision,
        };
      })
      .filter(m => m.currencies.includes(m.preferred));
    return {
      owner,
      markets,
      previous,
      ...chooseMarket(markets, settings.defaultCountry, previous),
    };
  },
);
