import { protect, allowedDraft } from './draft-protection';
const input =
  '<b class="hero">IKEA BILLY acme 木架 case-oak {{size}} {count} %s</b>';
it('only passes masked copy and restores exact tokens, including the glossary, brand and SKU', () => {
  const field = protect(input, ['acme', 'case-oak']);
  expect(field.text).not.toMatch(/IKEA|BILLY|acme|case|size|count|%s|hero|<|>/);
  expect(field.restore(field.text.replace('木架', 'Shelf'))).toBe(
    input.replace('木架', 'Shelf'),
  );
  for (const bad of [
    field.text.replace('⟦1⟧', 'other'),
    field.text.replace('⟦2⟧', 'BILL'),
    field.text.replace('⟦5⟧', ''),
    field.text + '<script>',
    field.text + '⟦0⟧',
    field.text + '{extra}',
    field.text + '\n',
  ])
    expect(() => field.restore(bad)).toThrow();
});
it('only selects missing or outdated approved copy without a manual draft', () => {
  const f = {
    resource: 'product:p',
    field: 'name',
    status: 'missing',
    candidate: '',
    published: false,
    text: '',
    required: true,
  };
  expect(allowedDraft(f)).toBe(true);
  expect(
    allowedDraft({ ...f, status: 'stale', published: true, text: 'Live' }),
  ).toBe(true);
  for (const edit of [
    { field: 'sku' },
    { field: 'price' },
    { resource: 'user:p' },
    { candidate: 'manual' },
    { status: 'published' },
    { status: 'unverified' },
    { required: false },
    { status: 'stale', text: 'Draft' },
  ])
    expect(allowedDraft({ ...f, ...edit })).toBe(false);
});
