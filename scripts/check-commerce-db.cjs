// Explicit operator check, never part of the production build or a public route.
const { spawnSync } = require('node:child_process');
const { dirname, resolve } = require('node:path');
const { createHash } = require('node:crypto');
const { existsSync, readdirSync, readFileSync } = require('node:fs');

function target() {
  const raw = process.env.YOYO_DATABASE_URL;
  if (!URL.canParse(raw)) return;
  const url = new URL(raw);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.hash) return;
  const options = url.searchParams;
  for (const key of options.keys()) {
    if (!['sslmode', 'schema', 'connection_limit'].includes(key) || options.getAll(key).length !== 1) return;
  }
  if (options.has('schema') && options.get('schema') !== 'public') return;
  const local = url.hostname === '127.0.0.1' && /^\/yoyo_[a-z0-9_]+_test$/.test(url.pathname);
  const neon = /^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$/.test(url.hostname) &&
    !url.hostname.includes('-pooler.') && url.pathname === '/yoyo_mall' &&
    (!url.port || url.port === '5432') && options.get('sslmode') === 'require';
  if (local || neon) return url;
}

// Same five retained objects as tests/e2e/batch.py. Never execute the diff.
const retained = new Set([
  'ALTER TABLE "products" DROP CONSTRAINT "products_brandId_fkey";',
  'ALTER TABLE "products" DROP COLUMN "brandId";',
  'DROP TABLE "brands";', 'DROP TABLE "notification_templates";', 'DROP TYPE "UserTargetType";',
]);
function inspectModel(url) {
  const schema = 'prisma/schema.prisma';
  const cli = resolve(dirname(require.resolve('prisma/package.json')), require('prisma/package.json').bin.prisma);
  const run = (...args) => spawnSync(process.execPath, [cli, 'migrate', ...args], {
    env: { PATH: process.env.PATH, DATABASE_URL: url.href, CHECKPOINT_DISABLE: '1' },
    encoding: 'utf8', timeout: 45000,
  });
  const status = run('status', '--schema', schema);
  const diff = run('diff', '--from-config-datasource', '--to-schema', schema, '--script');
  if (diff.status !== 0) throw new Error('diff');
  const changes = diff.stdout.split(/\r?\n/).filter(line => line && !line.startsWith('--'));
  return { migrationStatus: status.status === 0, unexpectedDiffLines: changes.filter(line => !retained.has(line)).length };
}

async function inspect(db, url) {
  await db.$executeRaw`SET TRANSACTION READ ONLY`;
  await db.$executeRaw`SET LOCAL lock_timeout = '1s'`;
  await db.$executeRaw`SET LOCAL statement_timeout = '5s'`;
  const [scope] = await db.$queryRaw`SELECT current_database() AS db, current_schema() AS schema,
    current_setting('transaction_read_only') AS mode, to_regclass('public._prisma_migrations') IS NOT NULL AS history,
    to_regclass('public.cart_items') IS NOT NULL AS cart`;
  if (scope.db !== url.pathname.slice(1) || scope.schema !== 'public' || scope.mode !== 'on') throw new Error('scope');
  const files = readdirSync('prisma/migrations', { withFileTypes: true }).filter(f => f.isDirectory());
  const digests = new Map(files.map(({ name }) => [name, createHash('sha256')
    .update(readFileSync(`prisma/migrations/${name}/migration.sql`)).digest('hex')]));
  const rows = scope.history ? await db.$queryRaw`SELECT migration_name, checksum, finished_at, applied_steps_count, rolled_back_at
    FROM public._prisma_migrations` : [];
  let mismatches = 0;
  let rolledBack = 0;
  for (const row of rows) {
    if (row.rolled_back_at) {
      rolledBack++;
      continue;
    }
    if (!row.finished_at || !row.applied_steps_count || digests.get(row.migration_name) !== row.checksum) mismatches++;
    digests.delete(row.migration_name);
  }
  const [index] = await db.$queryRaw`SELECT pg_get_indexdef(indexrelid) AS definition FROM pg_index
    WHERE indexrelid = to_regclass('public.cart_items_no_variant_key') AND indrelid = to_regclass('public.cart_items')
    AND indisvalid AND indisready AND indisunique`;
  const cartIndex = !!index?.definition.endsWith(' USING btree ("userId", "productId") WHERE ("variantId" IS NULL)');
  const [duplicates] = scope.cart ? await db.$queryRaw`SELECT count(*)::int AS groups FROM (
    SELECT 1 FROM public.cart_items WHERE "variantId" IS NULL GROUP BY "userId", "productId" HAVING count(*) > 1
  ) AS repeated` : [];
  return { migrations: rows.length, rolledBack, missing: digests.size, mismatches, cartIndex, duplicateGroups: duplicates?.groups ?? null };
}

async function main() {
  const url = target();
  if (!url || ['.env', 'prisma/.env'].some(file => existsSync(file))) {
    console.log(JSON.stringify({ error: 'INVALID_TARGET' }));
    return 2;
  }
  process.env.DATABASE_URL = url.href;
  const { createPrisma } = require('../prisma/client.cjs');
  const db = createPrisma({ log: [] });
  try {
    const history = await db.$transaction(tx => inspect(tx, url), { timeout: 30000 });
    const model = inspectModel(url);
    const schemaReady = model.migrationStatus && model.unexpectedDiffLines === 0 && !history.missing &&
      !history.rolledBack && !history.mismatches && history.cartIndex && history.duplicateGroups === 0;
    let destinations = null;
    if (schemaReady) {
      const { checkoutDestinations } = require('../src/lib/server/checkout-quote');
      destinations = await db.$transaction(async tx => {
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
        return (await checkoutDestinations(tx)).length;
      });
    }
    console.log(JSON.stringify({ ...model, ...history, schemaReady, destinations }));
    return schemaReady && destinations > 0 ? 0 : 1;
  } finally {
    await db.$disconnect();
  }
}

main().then(code => { process.exitCode = code; }).catch(() => {
  // Prisma diagnostics can contain connection details. Keep all output aggregate-only.
  console.log(JSON.stringify({ error: 'PREFLIGHT_FAILED' }));
  process.exitCode = 2;
});
