import { generateProductSEO } from './seo-metadata';

const sample = {
  id: 'legacy-id',
  slug: 'travel-bag',
  name: 'Travel Bag',
  description: 'Leather',
  currency: 'USD',
  price: 12,
  images: ['/cover.png'],
  locale: 'en-US' as const,
  inStock: true,
  locales: ['en-US' as const],
};
test('published translations alone receive canonical and reciprocal paths', () => {
  const result = generateProductSEO(sample);
  expect(result.alternates?.canonical).toEqual(
    expect.stringMatching(/\/en-US\/products\/travel-bag$/),
  );
  expect(result.alternates?.languages).toEqual({
    'en-US': result.alternates?.canonical,
  });
  expect(result.other?.['product:price:currency']).toBe('USD');
});
test('a private quote cannot become a public price or indexable fallback', () => {
  const result = generateProductSEO({
    ...sample,
    marketKey: 'ie:1:EUR',
    price: 99,
    description: '',
    currency: 'EUR',
  });
  expect(result.other?.['product:price:amount']).toBeUndefined();
  expect(JSON.stringify(result)).not.toContain('EUR');
  expect(result.robots).toMatchObject({ index: false });
});
