import { trackingLink } from './shipment-tracking';
test('only known carrier templates may be opened', () => {
  expect(trackingLink('USPS', 'TEST-1')).toBe(
    'https://tools.usps.com/go/TrackConfirmAction?tLabels=TEST-1',
  );
  expect(trackingLink('UPS', 'TEST-1')).toBe(
    'https://www.ups.com/track?tracknum=TEST-1',
  );
  expect(trackingLink('https://example.invalid', 'TEST')).toBeNull();
  expect(trackingLink('UPS', 'a&next=evil')).toBeNull();
});
