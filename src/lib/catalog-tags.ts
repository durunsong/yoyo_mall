const englishTags: Record<string, string> = {
  手机: 'Phone',
  新品: 'New',
  家具: 'Furniture',
  护肤: 'Skincare',
  男装: 'Menswear',
  家纺: 'Textiles',
  餐厨: 'Dining',
  健身: 'Fitness',
  女装: 'Womenswear',
  电脑: 'Computers',
  鞋靴: 'Shoes',
  热卖: 'Best seller',
  耳机: 'Earbuds',
  音箱: 'Speaker',
  包袋: 'Bags',
  厨具: 'Cookware',
  户外: 'Outdoor',
  键盘: 'Keyboard',
};

export function localizeTags(tags: string[], locale: string) {
  if (locale === 'zh-CN') return tags;
  return tags.map(tag => englishTags[tag] ?? tag);
}
