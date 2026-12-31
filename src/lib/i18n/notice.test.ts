import { missingIdentity } from './review';
it('does not publish half an order notification', () => {
  expect(
    missingIdentity(
      'notice:shipped',
      [{ field: 'title', text: '発送しました' }],
      [],
    ),
  ).toBe(true);
});
