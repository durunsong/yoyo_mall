import 'server-only';

function dataCache(): typeof import('next/cache') {
  // Standalone Jest DOM suites do not provide the Next runtime's web APIs.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('next/cache');
}

export type PublicTag =
  | 'settings'
  | 'packs'
  | 'home'
  | 'catalog'
  | 'services'
  | 'announcements'
  | 'translations'
  | 'search';
const tag = (name: PublicTag) => `store:${name}`;

// Only JSON-safe public projections. Resolve request/market state outside the
// callback. Standalone workers and integration tests have no Next Data Cache.
export function publicRead<A extends unknown[], T>(
  key: string,
  tags: PublicTag[],
  read: (...args: A) => Promise<T>,
) {
  return process.env.NEXT_RUNTIME
    ? dataCache().unstable_cache(read, [key], {
        tags: tags.map(tag),
        revalidate: 30,
      })
    : read;
}

export function invalidatePublic(...names: PublicTag[]) {
  if (!process.env.NEXT_RUNTIME) return true;
  let ok = true;
  for (const name of names) {
    try {
      dataCache().revalidateTag(tag(name), { expire: 0 });
    } catch {
      // A cache outage must not invite a retry of an already committed write.
      console.warn('[public-cache] Failed to expire', tag(name));
      ok = false;
    }
  }
  return ok;
}
