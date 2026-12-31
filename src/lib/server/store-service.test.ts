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
test('default review publishes bilingual operational policies without placeholder contacts', () => {
  const data = servicePublication([
    {
      id: 'seed',
      type: 'email',
      value: 'support@yoyomall.com',
      updatedAt,
      isActive: true,
    },
  ]);
  expect(data.contacts).toEqual([]);
  for (const locale of ['zh-CN', 'en-US'] as const) {
    expect(data.policies[locale].shipping).toHaveLength(3);
    expect(data.policies[locale].returns).toHaveLength(2);
    expect(data.policies[locale].privacy).toHaveLength(1);
    expect(data.policies[locale].terms).toHaveLength(1);
  }
  expect(data.policies['zh-CN'].shipping?.[1]).toContain('6%');
  expect(data.policies['zh-CN'].returns?.[0]).toContain('30');
});
test('default review publishes the approved store email only', () => {
  const approved = {
    id: 'contact-email',
    type: 'email',
    value: '2603948701@qq.com',
    updatedAt: new Date('2026-12-29T10:48:16.917Z'),
    isActive: true,
  };
  expect(servicePublication([approved]).contacts).toEqual([approved]);
  expect(
    servicePublication([{ ...approved, updatedAt: new Date(0) }]).contacts,
  ).toEqual([]);
});

test('only the approved revision in this exact market can replace a policy', () => {
  const version = {
    scope: 'US',
    locale: 'en-US',
    slug: 'returns',
    draft: ['pending'],
    revision: 4,
    approved: ['limits', 'steps'],
    source: 'review-1',
    publishedVersion: 3,
  };
  expect(
    servicePublication([], review, [version], 'US').policies['en-US'].returns,
  ).toEqual(['limits', 'steps']);
  expect(
    servicePublication([], review, [version], 'DE').policies['en-US'].returns,
  ).toBeUndefined();
  expect(
    servicePublication([], review, [version], 'US').policies['zh-CN'].returns,
  ).toBeUndefined();
  for (const changed of [
    { source: '' },
    { publishedVersion: 0 },
    { approved: ['partial'] },
  ]) {
    expect(
      servicePublication([], review, [{ ...version, ...changed }], 'US')
        .policies['en-US'].returns,
    ).toBeUndefined();
  }
});

test('a Japanese approval must match the reviewed source revision; withdrawal blocks reuse', () => {
  const source = {
    scope: 'store',
    locale: 'zh-CN',
    slug: 'returns',
    revision: 2,
    publishedVersion: 1,
    approved: ['测试条件', '测试流程'],
    draft: [],
    source: 'fixture',
  };
  const target = {
    ...source,
    locale: 'ja-JP',
    approved: ['返品条件', '手続き'],
    approvedFrom: 'zh-CN',
    approvedRevision: '1',
  };
  const publish = (release: typeof source) =>
    servicePublication([], review, [release, target]);
  expect(publish(source).policies['ja-JP']?.returns).toEqual(target.approved);
  expect(
    publish({ ...source, publishedVersion: 2 }).policies['ja-JP']?.returns,
  ).toBeUndefined();
  expect(
    publish({ ...source, publishedVersion: 0 }).policies['ja-JP']?.returns,
  ).toBeUndefined();
});
