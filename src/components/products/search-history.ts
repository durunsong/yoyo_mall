import { publicTerm } from '@/lib/products/search-outcomes';

export function recentSearches(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]');
    if (Array.isArray(saved))
      return saved
        .filter(value => typeof value === 'string' && publicTerm(value))
        .slice(0, 6);
  } catch {
    // Storage may be disabled or contain malformed data.
  }
  return [];
}

export function rememberSearch(key: string, value: string) {
  const term = publicTerm(value);
  if (!term) return;
  const recent = recentSearches(key).filter(item => publicTerm(item) !== term);
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify([value.trim(), ...recent].slice(0, 6)),
    );
  } catch {
    // A search must still work without storage.
  }
}
