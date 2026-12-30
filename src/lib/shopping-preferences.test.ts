import {
  browserLanguage,
  chooseMarket,
  preferenceKeys,
  resetPriceFilters,
} from './shopping-preferences';
const markets = [
  {
    country: 'US',
    name: 'USA',
    preferred: 'USD',
    currencies: ['USD', 'EUR'],
    revision: 1,
  },
  {
    country: 'DE',
    name: 'Germany',
    preferred: 'EUR',
    currencies: ['EUR'],
    revision: 2,
  },
];
test('only serviceable markets can be recommended, never inferred from language', () => {
  expect(chooseMarket(markets, 'DE')).toEqual({
    country: 'DE',
    currency: 'EUR',
    confirmed: false,
    invalid: false,
  });
  expect(chooseMarket(markets, 'FR')).toMatchObject({
    country: 'US',
    currency: 'USD',
    confirmed: false,
  });
  expect(chooseMarket(markets, 'DE', 'US.EUR')).toEqual({
    country: 'US',
    currency: 'EUR',
    confirmed: true,
    invalid: false,
  });
  for (const stale of ['DE.USD', 'FR.EUR', 'US.USD.extra', 'invalid'])
    expect(chooseMarket(markets, 'DE', stale)).toMatchObject({
      confirmed: false,
      invalid: true,
      country: '',
      currency: '',
    });
  expect(chooseMarket([], 'US').country).toBe('');
});
test('language recommendations respect q weights, publication and explicit exclusions', () => {
  expect(
    browserLanguage('fr, en-GB;q=0.5, zh-CN;q=0.7', ['en-US', 'zh-CN']),
  ).toBe('zh-CN');
  expect(browserLanguage('zh-CN,en;q=0', ['en-US'])).toBeUndefined();
  expect(browserLanguage('en-US;q=0.1,zh;q=0.8', ['en-US'])).toBe('en-US');
  expect(preferenceKeys('a').market).not.toBe(preferenceKeys('b').market);
  expect(preferenceKeys('a').locale).not.toBe(preferenceKeys(null).locale);
});

test('a language-only storage event never clears monetary filters', () => {
  const search = '?minPrice=5&maxPrice=25&q=Quartz&page=2';
  const list = { pathname: '/products', search };
  expect(resetPriceFilters(list, 'US.USD', undefined)).toBe(search);
  expect(resetPriceFilters(list, 'US.USD', 'USD')).toBe(search);
  expect(resetPriceFilters(list, 'US.USD', 'EUR')).toBe('?q=Quartz');
  expect(resetPriceFilters({ pathname: '/orders', search }, 'US.USD', 'EUR')).toBe(search);
});
