// pg does not interpret Prisma's pool size and timeout query parameters.
function databaseOptions(connectionString) {
  if (!URL.canParse(connectionString)) throw new Error('Invalid DATABASE_URL');
  const url = new URL(connectionString);
  if (
    !['postgresql:', 'postgres:'].includes(url.protocol) ||
    !url.hostname ||
    url.pathname.length < 2
  ) {
    throw new Error('Invalid DATABASE_URL');
  }
  const params = url.searchParams;
  function number(key, fallback, min = 0) {
    if (!params.has(key)) return fallback;
    const value = Number(params.get(key));
    if (!Number.isSafeInteger(value) || value < min)
      throw new Error(`Invalid DATABASE_URL ${key}`);
    return value;
  }
  return {
    schema: params.get('schema') || 'public',
    pool: {
      connectionString,
      max: number('connection_limit', 10, 1),
      connectionTimeoutMillis: number('connect_timeout', 5) * 1000,
      statement_timeout: number('socket_timeout', 0) * 1000,
    },
  };
}

module.exports = { databaseOptions };
