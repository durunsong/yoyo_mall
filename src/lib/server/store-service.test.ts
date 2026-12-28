import { servicePublication, type ServiceReview } from './store-service';
const updatedAt = new Date('2026-01-15T00:00:00Z');
const contact = {
  id: 'contact',
  type: 'email',
  value: 'test@example.invalid',
  updatedAt,
  isActive: true,
};
const approval = { source: 'test-only', enabled: true };
const policies = {
  shipping: {
    ...approval,
    area: 'test area',
    fees: 'test fees',
    timing: 'test timing',
  },
  returns: { ...approval, conditions: 'test conditions', steps: 'test steps' },
  privacy: { ...approval, text: 'test privacy' },
  terms: { ...approval, text: 'test terms' },
};
const review: ServiceReview = {
  policies: { 'zh-CN': policies, 'en-US': policies },
  contacts: [
    { ...approval, id: contact.id, updatedAt: updatedAt.toISOString() },
  ],
};
test('complete bilingual approvals are available without leaking sources in the public data', () => {
  const data = servicePublication([contact], review);
  expect(data.blockers).toEqual([]);
  expect(data.contacts).toEqual([contact]);
  expect(data.policies['zh-CN'].shipping).toEqual([
    'test area',
    'test fees',
    'test timing',
  ]);
  expect(JSON.stringify(data.policies)).not.toContain('test-only');
});
test('disabled, incomplete, unapproved and missing entries do not pass review', () => {
  const missing = servicePublication([{ ...contact, updatedAt: new Date(0) }], {
    ...review,
    policies: {
      'en-US': {
        ...policies,
        terms: { ...policies.terms, enabled: false },
        privacy: { ...policies.privacy, source: ' ' },
        shipping: { ...policies.shipping, fees: '' },
      },
    },
  });
  expect(missing.contacts).toEqual([]);
  expect(missing.policies['zh-CN']).toEqual({});
  expect(missing.policies['en-US']).toEqual({
    returns: ['test conditions', 'test steps'],
  });
  expect(missing.blockers).toHaveLength(8);
  expect(
    servicePublication([{ ...contact, isActive: false }], review).contacts,
  ).toEqual([]);
  expect(
    servicePublication([{ ...contact, value: 'support@yoyomall.com' }], review)
      .contacts,
  ).toEqual([]);
});
