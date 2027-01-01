import { createPrisma } from '../prisma/client.cjs';
import { readFileSync } from 'node:fs';
import {
  DemoError,
  seedSearch,
  promptCopy,
  publishCopy,
  type CopyBook,
} from './storefront-copy';
import { parseArgs } from 'node:util';
import { demoPlan, polish } from './storefront-demo';

const db = createPrisma();
const rollback = new Error('preview');
async function run() {
  const { values } = parseArgs({
    options: {
      'dry-run': { type: 'boolean' },
      apply: { type: 'boolean' },
      'prompt-copy': { type: 'boolean' },
      'search-only': { type: 'boolean' },
      'scope-welcome10': { type: 'boolean' },
      phone: { type: 'string' },
      shoes: { type: 'string' },
      serum: { type: 'string' },
      care: { type: 'string' },
      deals: { type: 'string' },
      market: { type: 'string' },
    },
  });
  const { phone, shoes, serum, care, market, deals, apply } = values;
  if (!!apply === !!values['dry-run'])
    throw new DemoError('Choose --dry-run or --apply');
  const reviewed = values['prompt-copy']
    ? promptCopy.parse(JSON.parse(readFileSync(0, 'utf8')))
    : undefined;
  const plan = values['search-only']
    ? null
    : demoPlan.parse({
        phone,
        shoes,
        serum,
        care,
        market,
        deals: deals?.split(','),
      });
  await db.$transaction(
    async tx => {
      if (plan) await polish(tx, plan, reviewed, !!values['scope-welcome10']);
      else {
        const book: CopyBook = new Map();
        await seedSearch(tx, book, reviewed);
        await publishCopy(tx, book);
      }
      if (!apply) throw rollback;
    },
    { isolationLevel: 'Serializable', timeout: 120000 },
  );
  console.log('Applied');
}
run()
  .catch(error => {
    if (error === rollback) return console.log('Dry run rolled back');
    console.error(
      'Not applied:',
      error instanceof DemoError
        ? error.message
        : (error.code ?? 'Check demo plan, translations and input format'),
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
