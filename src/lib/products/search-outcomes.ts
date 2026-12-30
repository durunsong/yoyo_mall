// Conservative analytics allowlist. Reject the entire value; never retain a redacted substring.
export function publicTerm(value: string) {
  const term = value
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (
    !/^[\p{L}\p{M}\d -]{1,48}$/u.test(term) ||
    !/[\p{L}]/u.test(term) ||
    term.replace(/\D/g, '').length > 4
  )
    return null;
  if (
    /地址|电话|邮箱|微信|密码|收件|身份证|街道|路\d|号楼|\b(?:address|email|phone|password|passcode|account|token|secret|street|avenue|road|suite|postcode|zip|ssn|at .+ dot)\b/i.test(
      term,
    )
  )
    return null;
  if (/^\d+ .+ (?:st|ave|rd|dr|blvd|ln)$/.test(term)) return null;
  return term;
}
type Point = {
  key: string;
  market: string;
  locale: string;
  term: string;
  hits: number;
  clicks: number;
};
export function summarizeSearch(rows: Point[]) {
  const groups = new Map<
    string,
    Omit<Point, 'key'> & { total: number; empty: number }
  >();
  const seen = new Set<string>();
  let empty = 0,
    clicks = 0;
  for (const row of rows) {
    const term = publicTerm(row.term);
    if (!term || seen.has(row.key)) continue;
    seen.add(row.key);
    const { market, locale } = row;
    const id = JSON.stringify([market, locale, term]);
    const group = groups.get(id) ?? {
      market,
      locale,
      term,
      total: 0,
      empty: 0,
      clicks: 0,
      hits: 0,
    };
    group.total++;
    group.hits += row.hits;
    group.clicks += row.clicks;
    clicks += row.clicks;
    if (row.hits === 0) {
      group.empty++;
      empty++;
    }
    groups.set(id, group);
  }
  const total = seen.size;
  return {
    total,
    empty,
    clicks,
    rate: total ? empty / total : null,
    groups: Array.from(groups.values()).sort(
      (a, b) => b.total - a.total || a.term.localeCompare(b.term),
    ),
  };
}
