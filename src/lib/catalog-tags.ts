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

const japaneseTags: Record<string, string> = {
  手机: 'スマートフォン',
  新品: '新着',
  家具: '家具',
  护肤: 'スキンケア',
  男装: 'メンズ',
  家纺: 'ホームリネン',
  餐厨: 'キッチン・ダイニング',
  健身: 'フィットネス',
  女装: 'レディース',
  电脑: 'PC・周辺機器',
  鞋靴: 'シューズ',
  热卖: '人気',
  耳机: 'イヤホン',
  音箱: 'スピーカー',
  包袋: 'バッグ',
  厨具: '調理器具',
  户外: 'アウトドア',
  键盘: 'キーボード',
};

const englishMaterials: Record<string, string> = {
  玻璃: 'Glass',
  铝合金: 'Aluminum alloy',
  刨花板: 'Particleboard',
  贴面: 'Veneer finish',
  玻璃瓶: 'Glass bottle',
  聚酯纤维: 'Polyester',
  全棉: '100% Cotton',
  陶瓷: 'Ceramic',
  TPE: 'TPE',
  亚麻: 'Linen',
  网布: 'Mesh',
  钢材: 'Steel',
  橡胶: 'Rubber',
  塑料: 'Plastic',
  硅胶: 'Silicone',
  织物: 'Fabric',
  帆布: 'Canvas',
  皮革饰边: 'Leather trim',
  不粘涂层: 'Non-stick coating',
  尼龙: 'Nylon',
  金属定位板: 'Metal switch plate',
  皮革: 'Leather',
};

const japaneseMaterials: Record<string, string> = {
  玻璃: 'ガラス',
  铝合金: 'アルミニウム合金',
  刨花板: 'パーティクルボード',
  贴面: '化粧板仕上げ',
  玻璃瓶: 'ガラスボトル',
  聚酯纤维: 'ポリエステル',
  全棉: 'コットン100%',
  陶瓷: 'セラミック',
  TPE: 'TPE',
  亚麻: 'リネン',
  网布: 'メッシュ',
  钢材: 'スチール',
  橡胶: 'ラバー',
  塑料: 'プラスチック',
  硅胶: 'シリコーン',
  织物: 'ファブリック',
  帆布: 'キャンバス',
  皮革饰边: 'レザートリム',
  不粘涂层: 'ノンスティック加工',
  尼龙: 'ナイロン',
  金属定位板: 'メタルプレート',
  皮革: 'レザー',
};

export function localizeTags(tags: string[], locale: string) {
  if (locale === 'zh-CN') return tags;
  const dict = locale === 'ja-JP' ? japaneseTags : englishTags;
  return tags.map(tag => dict[tag] ?? englishTags[tag] ?? tag);
}

export function localizeMaterials(materials: string[], locale: string) {
  if (locale === 'zh-CN') return materials;
  const dict = locale === 'ja-JP' ? japaneseMaterials : englishMaterials;
  return materials.map(
    material => dict[material] ?? englishMaterials[material] ?? material,
  );
}
