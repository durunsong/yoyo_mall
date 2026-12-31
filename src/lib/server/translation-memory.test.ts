import type { Prisma } from '@prisma/client';
import { policy } from './translation-memory';

it('does not reuse a decision across source languages, contexts, variables, policy revisions, or disabled reads', async () => {
  const rule = {
    id: 1,
    term: '织物',
    target: 'Fabric',
    enabled: true,
    revision: 1,
  };
  const db = {
    translationTerm: { findMany: jest.fn(async () => [rule]) },
  } as unknown as Prisma.TransactionClient;
  const field = {
    resource: 'category:a',
    field: 'name',
    original: '织物 {size}',
    locale: 'en-US',
    sourceLocale: 'zh-CN',
  };
  const input = await policy(db, field);
  expect(input.indexable).toBe(true);
  expect((await policy(db, { ...field, resource: 'category:b' })).key).toBe(
    input.key,
  );
  for (const change of [
    { locale: 'ja-JP' },
    { sourceLocale: 'de-DE' },
    { field: 'description' },
    { original: '织物 {color}' },
  ])
    expect((await policy(db, { ...field, ...change })).key).not.toBe(input.key);
  expect((await policy(db, { ...field, sourceLocale: null })).indexable).toBe(
    false,
  );
  rule.enabled = false;
  rule.revision++;
  expect((await policy(db, field)).key).not.toBe(input.key);
  const old = process.env.YOYO_TRANSLATION_MEMORY;
  try {
    process.env.YOYO_TRANSLATION_MEMORY = 'off';
    const disabled = await policy(db, { ...field, original: 'IKEA 织物' });
    expect(disabled.indexable).toBe(false);
    expect(disabled.mask.text).toBe('⟦0⟧ 织物');
  } finally {
    if (old === undefined) delete process.env.YOYO_TRANSLATION_MEMORY;
    else process.env.YOYO_TRANSLATION_MEMORY = old;
  }
});
