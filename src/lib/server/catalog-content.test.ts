import { applyTranslations, collectFields, version } from './catalog-content';

test('same names and reordering never transfer image or option text; unconfirmed and stale source rows do not override live text', () => {
  const image = { id: 'a', alt: '新图片' };
  const book = {
    id: 'p',
    name: '书架',
    images: [{ id: 'b', alt: '新图片' }, image],
    variants: [
      { id: 'x', name: '白色' },
      { id: 'y', name: '白色' },
    ],
  };
  const fields = collectFields('product', [book]);
  const row = {
    field: 'name',
    locale: 'en-US',
    published: true,
    source: false,
    sourceVersion: version('旧图片'),
    updatedAt: new Date(),
  };
  applyTranslations(
    fields,
    [
      { ...row, resource: 'image:a', field: 'alt', text: 'Front' },
      { ...row, resource: 'variant:y', text: 'White' },
      { ...row, resource: 'product:p', text: 'Old', source: true },
    ],
    'en-US',
    'en-US',
  );
  expect(book.images.map(x => x.alt)).toEqual(['新图片', 'Front']);
  expect(book.variants.map(x => x.name)).toEqual(['白色', 'White']);
  expect(book.name).toBe('书架');
});
