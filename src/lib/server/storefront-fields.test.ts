jest.mock('@/lib/prisma', () => ({ prisma: { $queryRaw: jest.fn() } }));

import { prisma } from '@/lib/prisma';
import { storefrontFields } from './storefront-fields';

test('retry failed metadata reads and pick up additive migrations without a restart', async () => {
  const read = jest.mocked(prisma.$queryRaw);
  read.mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce([{ table_name: 'products', column_name: 'hsCode' }])
    .mockResolvedValueOnce([{ table_name: 'products', column_name: 'hsCode' },
      { table_name: 'product_variants', column_name: 'imageId' }]);
  jest.useFakeTimers();
  try {
    await expect(storefrontFields()).rejects.toThrow('offline');
    const [a, b] = await Promise.all([storefrontFields(), storefrontFields()]);
    expect(a).toBe(b);
    expect(a.product).toMatchObject({ hsCode: true, materials: false, status: true, price: true });
    expect(a.variant.imageId).toBe(false);
    jest.advanceTimersByTime(60_001);
    expect((await storefrontFields()).variant.imageId).toBe(true);
    expect(read).toHaveBeenCalledTimes(3);
  } finally {
    jest.useRealTimers();
  }
});
