import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import {
  writeOptions,
  saveQuantity,
} from '../src/lib/server/product-operations';
import { promotion } from '../src/lib/promotion';
import {
  DemoError,
  publishCopy,
  seedSearch,
  type promptCopy,
  type Copy,
  type CopyBook,
} from './storefront-copy';

const slug = z.string().min(1).max(128);
export const demoPlan = z
  .object({
    phone: slug,
    shoes: slug,
    serum: slug,
    care: slug,
    market: z.string().regex(/^[A-Z]{2}$/),
    deals: z.array(slug).min(6).max(8),
  })
  .strict()
  .refine(
    p =>
      new Set([p.phone, p.shoes, p.serum]).size === 3 &&
      new Set(p.deals).size === p.deals.length,
  );
export function splitStock(quantity: number, reserved: number) {
  if (reserved || quantity < 2)
    throw new DemoError('Insufficient or reserved inventory');
  return [Math.ceil(quantity / 2), Math.floor(quantity / 2)];
}
type DB = Prisma.TransactionClient;
const wash = 'sage-body-wash';
const unit = (s: string): Copy => [s, s, s];
const volume: Copy = ['容量', 'Volume', '容量'];
const details: Record<string, Copy> = {
  name: ['鼠尾草沐浴露', 'Sage body wash', 'セージのボディソープ'],
  shortDesc: [
    '清新草本香调，按压式瓶装',
    'Fresh herbal scent in a pump bottle',
    '爽やかなハーブの香りのポンプボトル',
  ],
  description: [
    '按压取适量沐浴露，在湿润的肌肤上轻揉起泡，再用清水冲洗。',
    'Dispense onto wet skin, lather gently and rinse with water.',
    '適量を手に取り、濡れた肌でやさしく泡立ててから洗い流してください。',
  ],
};
const gallery: Copy[] = [
  [
    '鼠尾草沐浴露正面',
    'Sage body wash, front view',
    'セージのボディソープの正面',
  ],
  ['泵头与泡沫细节', 'Pump and foam detail', 'ポンプと泡の拡大写真'],
];
const offer = {
  title: [
    '精选商品享 10% 优惠',
    'Save 10% on selected items',
    '対象商品が 10% オフ',
  ],
  description: [
    '结算时输入 WELCOME10，优惠仅限下列商品。',
    'Enter WELCOME10 at checkout for the items below.',
    '下記の対象商品のご購入時に WELCOME10 を入力してください。',
  ],
  tag: ['欢迎优惠', 'Welcome offer', 'ウェルカム特典'],
} satisfies Record<string, Copy>;

export async function polish(
  db: DB,
  plan: z.infer<typeof demoPlan>,
  reviewed: z.infer<typeof promptCopy> | undefined,
  scopeCoupon: boolean,
) {
  const book: CopyBook = new Map();
  const market = await db.marketConfig.findUniqueOrThrow({
    where: { countryCode: plan.market },
    select: { id: true, currency: true, salesEnabled: true },
  });
  if (!market.salesEnabled || market.currency !== 'USD')
    throw new DemoError('Expected active USD demo market');
  const category = await db.category.findUniqueOrThrow({
    where: { slug: plan.care, isActive: true },
    select: { id: true },
  });
  const original = await db.product.findMany({
    where: { status: 'PUBLISHED', slug: { not: wash } },
    select: {
      id: true,
      slug: true,
      currency: true,
      price: true,
      comparePrice: true,
      variants: { select: { sku: true } },
    },
  });
  const deals = original.filter(p => plan.deals.includes(p.slug));
  if (
    original.length !== 20 ||
    original.some(p => p.currency !== 'USD') ||
    deals.length !== plan.deals.length ||
    deals.some(p => !p.comparePrice?.gt(p.price))
  )
    throw new DemoError('Expected 20 USD demo products and valid deal slugs');
  const families: [string, Copy, Copy[], number][] = [
    [
      plan.phone,
      ['颜色', 'Color', 'カラー'],
      [
        ['墨黑', 'Ink black', 'ブラック'],
        ['雾蓝', 'Mist blue', 'ミストブルー'],
      ],
      5,
    ],
    [plan.shoes, ['尺码', 'Size', 'サイズ'], [unit('EU 39'), unit('EU 40')], 0],
    [plan.serum, volume, [unit('30 ml'), unit('50 ml')], 9],
    [wash, volume, [unit('250 ml'), unit('500 ml')], 6],
  ];
  if (
    original.some(
      p => p.variants.length && !families.some(([slug]) => slug === p.slug),
    )
  )
    throw new DemoError('Unexpected variant family');
  const parents = original.filter(p =>
    families.some(([key]) => key === p.slug),
  );
  if (parents.length !== 3)
    throw new DemoError('Expected three existing demo products');
  await seedSearch(db, book, reviewed);
  const regular = original.filter(
    p => !plan.deals.includes(p.slug) && p.comparePrice,
  );
  console.log('Clear comparePrice:', regular.map(p => p.slug).join(', '));
  if (regular.length)
    await db.product.updateMany({
      where: { id: { in: regular.map(p => p.id) } },
      data: { comparePrice: null },
    });
  if (!(await db.product.count({ where: { slug: wash } }))) {
    const body = await db.product.create({
      data: {
        slug: wash,
        sku: 'DEMO-SAGE-WASH',
        categoryId: category.id,
        status: 'PUBLISHED',
        price: '12.00',
        currency: 'USD',
        tags: [],
        weight: '0.35',
        name: details.name[0],
        shortDesc: details.shortDesc[0],
        description: details.description[0],
        inventory: { create: { quantity: 45 } },
        images: {
          create: ['bottle', 'pump'].map((name, i) => ({
            url: `/demo/body-wash-${name}.webp`,
            alt: gallery[i][0],
            sortOrder: i,
          })),
        },
      },
      include: { images: true },
    });
    for (const [field, copy] of Object.entries(details))
      book.set(`product:${body.id}/${field}`, copy);
    for (const image of body.images)
      book.set(`image:${image.id}/alt`, gallery[image.sortOrder]);
    await db.review.create({
      data: {
        product: { connect: { id: body.id } },
        user: {
          create: { name: 'Demo', email: 'sage-review@example.invalid' },
        },
        rating: 4,
        content: '[Demo] 按压方便。Easy to dispense. ポンプが使いやすいです。',
        isVerified: false,
        images: [],
      },
    });
  }
  for (const [slug, attr, values, extra] of families) {
    const p = await db.product.findUniqueOrThrow({
      where: { slug, status: 'PUBLISHED' },
      include: {
        inventory: true,
        variants: true,
        _count: { select: { orderItems: true, cartItems: true } },
      },
    });
    if (
      slug === wash &&
      (p.categoryId !== category.id || p.sku !== 'DEMO-SAGE-WASH')
    )
      throw new DemoError('Personal care slug conflict');
    const path = await db.catalogPath.findUnique({
      where: { kind_segment: { kind: 'products', segment: slug } },
    });
    if (path?.resource !== p.id)
      throw new DemoError(
        'Missing product route: verify the catalog_paths migration',
      );
    const sku = (i: number) => `${p.sku}-DEMO-${i + 1}`;
    if (
      p.variants.length === 2 &&
      values.every((_, i) => p.variants.some(v => v.sku === sku(i)))
    )
      continue;
    if (
      p.variants.length ||
      !p.trackInventory ||
      p.allowOutOfStock ||
      !p.inventory ||
      p._count.orderItems ||
      p._count.cartItems
    )
      throw new DemoError(
        `Cannot split ${slug}: existing activity or inventory conflict`,
      );
    if (await db.marketPrice.count({ where: { unit: `product:${p.id}` } }))
      throw new DemoError(
        'Parent market pricing must be reviewed before splitting',
      );
    const stock = splitStock(
      p.inventory.quantity,
      p.inventory.reservedQuantity,
    );
    await saveQuantity(
      db,
      { productId: p.id },
      0,
      undefined,
      p.inventory.quantity,
    );
    await writeOptions(
      db,
      p,
      values.map(([value], i) => ({
        name: value,
        sku: sku(i),
        price: p.price.plus(i * extra).toNumber(),
        quantity: stock[i],
        lowStockThreshold: p.inventory!.lowStockThreshold,
        isActive: true,
        image: null,
        attributes: [{ name: attr[0], value }],
      })),
    );
    const variants = await db.productVariant.findMany({
      where: { productId: p.id },
      include: { attributes: true },
    });
    for (const v of variants) {
      const value = values[v.sortOrder];
      book.set(`variant:${v.id}/name`, value);
      book.set(`attribute:${v.attributes[0].id}/name`, attr);
      book.set(`attribute:${v.attributes[0].id}/value`, value);
      if (p.comparePrice)
        await db.productVariant.update({
          where: { id: v.id },
          data: { comparePrice: p.comparePrice.plus(v.sortOrder * extra) },
        });
    }
    console.log('Split', slug, stock);
  }
  // A promotion changes checkout eligibility; never opt in on behalf of the operator.
  if (scopeCoupon) {
    const coupon = await db.coupon.findUniqueOrThrow({
      where: { code: 'WELCOME10' },
      include: { _count: { select: { redemptions: true } } },
    });
    const text = (index: number) => ({
      title: offer.title[index],
      description: offer.description[index],
      tag: offer.tag[index],
    });
    const display = promotion.parse({
      products: deals.map(p => p.id).sort(),
      'zh-CN': text(0),
      'en-US': text(1),
    });
    if (
      coupon.type !== 'PERCENTAGE' ||
      !coupon.value.eq(10) ||
      !coupon.isActive ||
      !coupon.expiresAt ||
      coupon.expiresAt <= new Date() ||
      (coupon.startsAt && coupon.startsAt > new Date()) ||
      (coupon.marketId && coupon.marketId !== market.id) ||
      (coupon.currency && coupon.currency !== 'USD')
    )
      throw new DemoError(
        'Expected active 10% welcome coupon in the selected USD market',
      );
    if (!coupon.promotion) {
      if (coupon.usageCount || coupon._count.redemptions)
        throw new DemoError(
          'Only an unused demo coupon with explicit --scope-welcome10 can be narrowed',
        );
      await db.coupon.update({
        where: { id: coupon.id },
        data: {
          startsAt: coupon.startsAt ?? coupon.createdAt,
          marketId: market.id,
          currency: 'USD',
          promotion: display,
        },
      });
      console.log('Scope WELCOME10 to', plan.market, plan.deals);
    } else if (
      JSON.stringify(promotion.parse(coupon.promotion)) !==
        JSON.stringify(display) ||
      !coupon.marketId ||
      !coupon.currency
    )
      throw new DemoError('Different welcome offer already exists');
    for (const [field, copy] of Object.entries(offer))
      book.set(`promotion:${coupon.id}/${field}`, copy);
  }
  if (
    await db.category.count({
      where: {
        isActive: true,
        children: { none: { isActive: true } },
        products: { none: { status: 'PUBLISHED' } },
      },
    })
  )
    throw new DemoError('Empty leaf category');
  await publishCopy(db, book);
}
