import { localizeMaterials, localizeTags } from './catalog-tags';

it('translates storefront tags for English and Japanese and leaves Chinese unchanged', () => {
  expect(localizeTags(['护肤', '新品', '热卖'], 'en-US')).toEqual([
    'Skincare',
    'New',
    'Best seller',
  ]);
  expect(localizeTags(['护肤', '新品', '热卖'], 'ja-JP')).toEqual([
    'スキンケア',
    '新着',
    '人気',
  ]);
  expect(localizeTags(['护肤'], 'zh-CN')).toEqual(['护肤']);
});

it('translates product materials for English and Japanese and leaves Chinese unchanged', () => {
  expect(localizeMaterials(['玻璃瓶', '全棉', '铝合金'], 'en-US')).toEqual([
    'Glass bottle',
    '100% Cotton',
    'Aluminum alloy',
  ]);
  expect(localizeMaterials(['玻璃瓶', '全棉', '铝合金'], 'ja-JP')).toEqual([
    'ガラスボトル',
    'コットン100%',
    'アルミニウム合金',
  ]);
  expect(localizeMaterials(['玻璃瓶'], 'zh-CN')).toEqual(['玻璃瓶']);
});
