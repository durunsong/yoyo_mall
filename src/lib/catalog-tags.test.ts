import { localizeTags } from './catalog-tags';

it('translates storefront tags for English and leaves Chinese unchanged', () => {
  expect(localizeTags(['护肤', '新品'], 'en-US')).toEqual(['Skincare', 'New']);
  expect(localizeTags(['护肤'], 'zh-CN')).toEqual(['护肤']);
});
