import { regionalError } from '../regional';
import type { Address, Order, Prisma, ShippingZone } from '@prisma/client';
import {
  deliverable,
  shippingSchema,
  type ShippingAddress,
} from '@/lib/shipping-address';

export class InvalidShipping extends Error {
  constructor(
    public readonly field: string,
    public readonly reason?: string,
  ) {
    super('INVALID_SHIPPING');
  }
}

type Client = Prisma.TransactionClient;
type Selection = {
  shippingAddress: ShippingAddress;
  shippingAddressId?: string;
  setDefault?: boolean;
};

export async function resolveShipping(
  db: Client,
  userId: string,
  selection: Selection,
) {
  const { shippingAddressId, shippingAddress } = selection;
  const saved = shippingAddressId
    ? await db.address.findFirst({
        where: { id: shippingAddressId, userId, type: 'SHIPPING' },
      })
    : null;
  if (shippingAddressId && !saved) throw new InvalidShipping('savedAddress');
  if (saved) {
    const original = shippingSchema.safeParse({
      ...saved,
      email: shippingAddress.email,
    });
    if (
      !original.success ||
      Object.keys(original.data).some(key => {
        const field = key as keyof ShippingAddress;
        return original.data[field] !== shippingAddress[field];
      })
    )
      throw new InvalidShipping('savedAddress');
  }
  const market = await resolveMarket(db, shippingAddress.country);
  const error = regionalError(market.regionalRules, shippingAddress);
  if (error) throw new InvalidShipping(error);
  if (market.requiresPostalCode && !shippingAddress.postalCode)
    throw new InvalidShipping('postalCode');
  return { market };
}

export async function resolveMarket(db: Client, country: string) {
  const market = await db.marketConfig.findFirst({
    where: { countryCode: country, ...deliverable },
    include: {
      shippingZones: {
        where: { enabled: true },
        orderBy: [{ baseFee: 'asc' }, { id: 'asc' }],
      },
    },
  });
  if (!market) throw new InvalidShipping('country', 'NO_LANE');
  return market;
}

export function selectShippingZone(
  market: { shippingZones: ShippingZone[] },
  weight: Prisma.Decimal,
  missingWeight: boolean,
  zeroWeight: boolean,
  categories: Set<string>,
  postalCode?: string,
) {
  const allowed = market.shippingZones.filter(
    row => !row.restrictedCategories?.some(id => categories.has(id)),
  );
  if (!allowed.length)
    throw new InvalidShipping(
      'country',
      market.shippingZones.length ? 'RESTRICTED' : 'NO_LANE',
    );
  const weighed = allowed.filter(
    row =>
      (!missingWeight && !(zeroWeight && row.feeCurrency)) ||
      (!row.maxWeight && !row.perKgFee?.gt(0)),
  );
  if (!weighed.length) throw new InvalidShipping('country', 'WEIGHT_REQUIRED');
  const zone = weighed.find(row => !row.maxWeight || row.maxWeight.gte(weight));
  if (!zone) throw new InvalidShipping('country', 'OVERWEIGHT');
  if (zone.postalRequired && !postalCode?.trim())
    throw new InvalidShipping('postalCode', 'POSTAL_REQUIRED');
  return zone;
}

export async function confirmShipping(
  tx: Client,
  userId: string,
  selection: Selection,
) {
  const snapshot = selection.shippingAddress;
  let id = selection.shippingAddressId;
  if (selection.setDefault) {
    await tx.address.updateMany({
      where: { userId, isDefault: true },
      data: { isDefault: false },
    });
    if (id) {
      await tx.address.update({
        where: { id, userId },
        data: { isDefault: true },
      });
    } else {
      const fields = shippingSchema.omit({ email: true }).parse(snapshot);
      const created = await tx.address.create({
        data: { ...fields, userId, isDefault: true },
      });
      id = created.id;
    }
  }
  return { shippingAddressId: id, shippingAddressSnapshot: snapshot };
}

export function orderShipping<
  T extends Order & { shippingAddress: Address | null },
>(order: T) {
  const { shippingAddressSnapshot, shippingAddress, ...rest } = order;
  // Internal replay data is never part of an order DTO.
  const safe: Partial<typeof rest> = rest;
  delete safe.checkoutAttemptId;
  delete safe.checkoutDigest;
  delete safe.cancellationBy;
  delete safe.cancellationError;
  const saved =
    shippingAddress?.userId === order.userId ? shippingAddress : null;
  const address = shippingAddressSnapshot ?? saved;
  return {
    ...rest,
    shippingAddress: address,
    shippingAddressSource: shippingAddressSnapshot
      ? 'snapshot'
      : saved
        ? 'addressBook'
        : 'missing',
  };
}
