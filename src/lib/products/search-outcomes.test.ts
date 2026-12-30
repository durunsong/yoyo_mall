import { publicTerm, summarizeSearch } from './search-outcomes';
it('uses distinct accepted submissions as denominator, never result clicks', () => {
  const entry = {
    key: 'one',
    market: 'IE',
    locale: 'en-US',
    term: 'cups',
    hits: 2,
    clicks: 1,
  };
  expect(
    summarizeSearch([
      entry,
      entry,
      { ...entry, key: 'two' },
      {
        ...entry,
        key: 'three',
        term: '罐子',
        market: 'AU',
        locale: 'zh-CN',
        hits: 0,
        clicks: 0,
      },
    ]),
  ).toMatchObject({ total: 3, empty: 1, rate: 1 / 3, clicks: 2 });
  expect(summarizeSearch([]).rate).toBeNull();
});
it('rejects sensitive or ambiguous input before dispatch, including compatibility digits', () => {
  for (const term of [
    'a@example.invalid',
    '＋１ 212 555 0000',
    '９９９９９９',
    '123-45-6789',
    '地址 宝安路 12号',
    '42 Elm Street',
    'https://example.invalid',
    'password abc',
    'user at example dot com',
    '4111 1111 1111 1111',
    '',
  ])
    expect(publicTerm(term)).toBeNull();
  expect(publicTerm('  Ear   BUDS ')).toBe('ear buds');
  expect(publicTerm('耳机')).toBe('耳机');
});
