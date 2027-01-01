const { PrismaPg } = require('@prisma/adapter-pg');
const { PrismaClient } = require('@prisma/client');
const { databaseOptions } = require('./database-options.cjs');

// Shared by Next, CLI scripts and the standalone CommonJS acceptance fixtures.
function createPrisma(options = {}) {
  const { pool, schema } = databaseOptions(process.env.DATABASE_URL);
  return new PrismaClient({
    ...options,
    adapter: new PrismaPg(pool, { schema }),
  });
}

module.exports = { createPrisma };
