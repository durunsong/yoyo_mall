import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { storedPromptSchema, configSchema } from '../src/lib/products/prompts';
import { identifyPrompts } from '../src/lib/server/prompt-identity';
import { inventory } from '../src/lib/server/translation-inventory';
import {
  publishTranslation,
  recordDecision,
} from '../src/lib/server/translation-publish';

export class DemoError extends Error {}

type DB = Prisma.TransactionClient;
export type Copy = [zh: string, en: string, ja: string];
export type CopyBook = Map<string, Copy>;
const operator = 'storefront-demo-v1';

const value = z.string().trim().min(1).max(256);
const copy = z.tuple([value, value, value]);
export const promptCopy = z
  .object({
    placeholder: copy,
    terms: z
      .array(z.tuple([copy, copy]))
      .min(1)
      .max(30),
  })
  .strict();
const defaults: z.infer<typeof promptCopy> = {
  placeholder: [
    '搜索商品、品牌或分类',
    'Search products, brands or categories',
    '商品・ブランド・カテゴリーを検索',
  ],
  terms: [
    [
      ['手机', 'Smartphones', 'スマートフォン'],
      [
        '手机,智能手机',
        'smartphones,phone,smartphone',
        'スマートフォン,スマホ,携帯電話',
      ],
    ],
    [
      ['运动鞋', 'Sneakers', 'スニーカー'],
      [
        '运动鞋,跑鞋',
        'sneakers,running shoes',
        'スニーカー,運動靴,ランニングシューズ',
      ],
    ],
    [
      ['精华液', 'Serum', '美容液'],
      ['精华液,精华', 'serum,skin care', '美容液,スキンケア'],
    ],
    [
      ['沐浴露', 'Body wash', 'ボディソープ'],
      [
        '沐浴露,沐浴乳',
        'body wash,shower gel',
        'ボディソープ,ボディウォッシュ',
      ],
    ],
  ],
};
// Only seed a new list when none exists. Never replace a merchant's targets,
// IDs, ordering, recommendations or market restrictions with demo content.
export async function seedSearch(db: DB, book: CopyBook, reviewed = defaults) {
  const current = await db.searchPromptConfig.findUnique({
    where: { id: 'global' },
  });
  const { placeholder, terms } = reviewed;
  const saved = current
    ? storedPromptSchema.parse(current.config)
    : { zh: '', en: '', suggestions: true, items: [] };
  const config = identifyPrompts(saved);
  config.zh ||= placeholder[0];
  config.en ||= placeholder[1];
  book.set('search:global/placeholder', placeholder);
  if (!config.items.length) {
    config.items = identifyPrompts({
      ...config,
      items: terms.map(([[zh, en], [zhAliases, enAliases]], order) => ({
        kind: 'keyword',
        target: zh,
        enabled: true,
        recommend: false,
        order,
        zh,
        en,
        zhAliases,
        enAliases,
      })),
    }).items;
  }
  for (const item of config.items) {
    if (!item.enabled) continue;
    const entry = terms.find(
      ([label]) =>
        (!item.zh || item.zh === label[0]) &&
        (!item.en || item.en === label[1]),
    );
    if (!entry) {
      if (
        !item.zh ||
        !item.en ||
        (!item.recommend && (!item.zhAliases || !item.enAliases))
      )
        throw new DemoError(
          'Provide reviewed labels and aliases with --prompt-copy',
        );
      continue; // Existing published copy can stand; missing translations fail below.
    }
    const [label, aliases] = entry;
    if (
      !item.recommend &&
      ((item.zhAliases && item.zhAliases !== aliases[0]) ||
        (item.enAliases && item.enAliases !== aliases[1]))
    )
      throw new DemoError(
        'Existing aliases differ; supply matching --prompt-copy',
      );
    item.zh ||= label[0];
    item.en ||= label[1];
    book.set(`prompt:${item.id}/label`, label);
    if (!item.recommend) {
      item.zhAliases ||= aliases[0];
      item.enAliases ||= aliases[1];
      book.set(`prompt:${item.id}/aliases`, aliases);
    }
  }
  if (!config.items.some(i => i.enabled && !i.recommend))
    throw new DemoError('Enable at least one hot term');
  const data = configSchema.parse(config);
  if (
    current &&
    JSON.stringify(configSchema.safeParse(current.config).data) ===
      JSON.stringify(data)
  )
    return;
  await db.searchPromptConfig.upsert({
    where: { id: 'global' },
    create: { id: 'global', revision: 1, config: data },
    update: { revision: { increment: 1 }, config: data },
  });
}

export async function publishCopy(db: DB, book: CopyBook) {
  for (const locale of ['en-US', 'ja-JP']) {
    let updated = 0;
    for (const row of (await inventory(db, locale)).rows) {
      const { resource, field, sourceVersion, liveVersion } = row;
      const copy = book.get(`${resource}/${field}`);
      if (!copy || row.status === 'published') continue;
      const text = copy[locale === 'en-US' ? 1 : 2];
      if (
        row.original !== copy[row.sourceLocale === 'en-US' ? 1 : 0] ||
        row.candidate ||
        row.pendingMachine ||
        (row.text && row.text !== text)
      )
        throw new DemoError(`Conflicting copy: ${resource}/${field}`);
      if (
        row.text === text &&
        row.published &&
        !row.catalog &&
        (locale === 'en-US' || resource === 'settings:global')
      ) {
        // Bilingual fields are already live in the source record. Verify without
        // saving that record again (which would bump the editor revision).
        const ref = { resource, field, locale };
        await recordDecision(
          db,
          { ...row, origin: 'manual' },
          operator,
          'verify',
          text,
        );
        await db.translationWork.create({
          data: {
            ...ref,
            sourceVersion,
            liveVersion,
            verifiedSource: sourceVersion,
            verifiedLive: liveVersion,
            operator,
            state: 'verified',
            origin: 'manual',
          },
        });
      } else {
        if (row.locked)
          throw new DemoError(`Locked copy: ${resource}/${field}`);
        await publishTranslation(
          db,
          { ...row, origin: 'manual' },
          operator,
          text,
        );
      }
      updated++;
    }
    const { complete, total, rows } = await inventory(db, locale);
    console.log({ locale, updated, complete, total });
    const missing = rows.filter(r => r.required && r.status !== 'published');
    if (missing.length)
      throw new DemoError(
        `Unpublished: ${missing
          .slice(0, 5)
          .map(r => r.resource + '/' + r.field)
          .join(', ')}`,
      );
  }
}
