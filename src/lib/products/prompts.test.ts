import {
  configSchema,
  emptyPrompts,
  presentPrompts,
  matchingAlias,
} from './prompts';

const item = {
  kind: 'category' as const,
  target: 'cat',
  enabled: true,
  order: 1,
  zh: '蓝牙耳机',
  en: 'Bluetooth Headphones',
  enAliases: 'wireless, headphones',
  zhAliases: '无线耳机',
};
const config = { ...emptyPrompts, en: 'Find headphones', items: [item] };
test('the same target survives localization and only labels and links are exposed', () => {
  expect(presentPrompts(config, 'zh-CN').items).toEqual([
    { label: '蓝牙耳机', href: '/products?category=cat' },
  ]);
  expect(presentPrompts(config, 'en-US')).toEqual({
    placeholder: 'Find headphones',
    items: [{ label: 'Bluetooth Headphones', href: '/products?category=cat' }],
  });
  expect(matchingAlias(config, 'WIRELESS')).toEqual(item);
  expect(matchingAlias(config, 'wire')).toBeUndefined();
  expect(matchingAlias(config, '无线耳机')).toEqual(item);
});
test('missing labels, disabled terms and ambiguous or empty targets cannot send a customer to the unfiltered list', () => {
  expect(
    presentPrompts(
      {
        ...config,
        items: [
          { ...item, en: '' },
          { ...item, enabled: false },
        ],
      },
      'en-US',
    ).items,
  ).toEqual([]);
  for (const target of [' ', 'all', '../bad'])
    expect(
      configSchema.safeParse({ ...config, items: [{ ...item, target }] })
        .success,
    ).toBe(false);
  expect(
    configSchema.safeParse({
      ...config,
      items: [item, { ...item, target: 'other' }],
    }).success,
  ).toBe(false);
  expect(
    presentPrompts(
      { ...config, items: [{ ...item, kind: 'keyword', target: 'a & b' }] },
      'zh-CN',
    ).items[0].href,
  ).toBe('/products?search=a+%26+b');
});
test('market terms and zero result picks are scoped, not added to normal hot searches', () => {
  const us = { ...item, country: 'US' };
  const gb = { ...item, country: 'GB', target: 'gb' };
  const pick = {
    ...item,
    country: 'GB',
    recommend: true,
    zhAliases: '',
    enAliases: '',
    target: 'pick',
  };
  const data = { ...config, suggestions: true, items: [us, gb, pick] };
  expect(configSchema.safeParse(data).success).toBe(true);
  expect(presentPrompts(data, 'en-US', 'GB').items.map(t => t.href)).toEqual([
    '/products?category=gb',
  ]);
  expect(presentPrompts(data, 'en-US').items).toEqual([]);
  expect(matchingAlias(data, 'wireless', 'US')?.target).toBe('cat');
  expect(matchingAlias(data, 'wireless', 'GB')?.target).toBe('gb');
});
test('third language uses reviewed labels, independent intent and market aliases only', () => {
  const hot = {
    ...item,
    country: 'JP',
    localized: { 'ja-JP': { label: 'イヤホン', aliases: '無線機' } },
  };
  const localized = {
    ...config,
    localized: { 'ja-JP': { placeholder: '探す' } },
    items: [hot],
  };
  expect(presentPrompts(config, 'ja-JP')).toEqual({
    placeholder: '',
    items: [],
  });
  expect(presentPrompts(localized, 'ja-JP', 'JP')).toEqual({
    placeholder: '探す',
    items: [{ label: 'イヤホン', href: '/products?category=cat' }],
  });
  expect(matchingAlias(localized, '無線機', 'JP')).toEqual(hot);
  expect(matchingAlias(localized, '無線機', 'GB')).toBeUndefined();
  expect(
    presentPrompts(localized, 'ja-JP', 'JP', 'prefix', '無線').items,
  ).toHaveLength(1);
  expect(configSchema.safeParse(localized).success).toBe(false);
});
