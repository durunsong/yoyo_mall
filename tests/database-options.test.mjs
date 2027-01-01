import assert from 'node:assert/strict';
import { test } from 'node:test';
import { databaseOptions } from '../prisma/database-options.cjs';

test('Prisma URL limits apply to the PostgreSQL pool and statements', () => {
  const url =
    'postgresql://127.0.0.1/test?connection_limit=5&socket_timeout=2&connect_timeout=3&schema=shop';
  const { pool, schema } = databaseOptions(url);
  assert.equal(pool.max, 5);
  assert.equal(pool.statement_timeout, 2000);
  assert.equal(pool.connectionTimeoutMillis, 3000);
  assert.equal(schema, 'shop');
});

test('a missing or invalid database target cannot fall back to the default pg database', () => {
  for (const url of [
    '',
    'https://example.invalid/',
    'postgres://localhost/db?connection_limit=0',
    'postgres://localhost/db?socket_timeout=-1',
  ]) {
    assert.throws(() => databaseOptions(url), /DATABASE_URL/);
  }
});
