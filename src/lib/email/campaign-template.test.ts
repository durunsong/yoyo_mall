import { renderCampaign } from './campaign-template';
const input = {
  titles: { 'zh-CN': '活动', 'en-US': 'Sale' },
  country: 'US',
  site: 'Fixture',
  contact: 'mail@example.invalid',
  currency: 'USD',
  stamp: '1',
  groupId: 'g',
  couponId: 'c',
  code: 'SALE',
  origin: 'https://example.invalid',
  templates: {
    'en-US': {
      subject: 'Today: {{title}}',
      body: '<p>{{code}} · {{currency}}</p>',
    },
  },
};
it('previews with no real address token and encodes HTML values', () => {
  const preview = renderCampaign(input, 'en-US', '<sale>');
  expect(preview.text).toContain('/en-US/deals#offer-SALE');
  expect(preview.text).toContain('token=PREVIEW');
  expect(preview.html).toContain('SALE · USD');
  const sent = renderCampaign(
    { ...input, site: '<mail>' },
    'en-US',
    'Offer',
    'a/b',
  );
  expect(sent.html).toContain('token=a%2Fb');
  expect(sent.html).toContain('&lt;mail&gt;');
});
it('identifies missing variables and never falls back across languages', () => {
  expect(() =>
    renderCampaign(
      {
        ...input,
        templates: {
          'en-US': { subject: '{{title}} {{code}} {{currency}}', body: '<br>' },
        },
      },
      'en-US',
      'Sale',
    ),
  ).toThrow('BODY_REQUIRED');
  expect(() => renderCampaign(input, 'zh-CN', '活动')).toThrow(
    'zh-CN: TEMPLATE_REQUIRED',
  );
  expect(() =>
    renderCampaign(
      {
        ...input,
        templates: { 'en-US': { subject: '{{title}}', body: '{{code}}' } },
      },
      'en-US',
      'Sale',
    ),
  ).toThrow('en-US: {{currency}}');
});
it('renders only the exact dynamic template and protects each offer variable', () => {
  const body =
    '<p>{{code}} · {{amount}} {{currency}} · {{date}} · {{unsubscribe}}</p>';
  const draft = (text: string) => ({
    ...input,
    amount: '25',
    date: '2027-01-31',
    templates: { 'ja-JP': { subject: '本日：{{title}}', body: text } },
  });
  const mail = renderCampaign(draft(body), 'ja-JP', '限定価格', 'one/two');
  expect(mail.subject).toBe('本日：限定価格');
  expect(mail.text).toContain('SALE · 25 USD · 2027-01-31');
  expect(mail.html).toContain('/ja-JP/deals');
  expect(mail.html.match(/token=one%2Ftwo/g)).toHaveLength(1);
  for (const key of ['amount', 'date', 'code', 'currency', 'unsubscribe'])
    expect(() =>
      renderCampaign(
        draft(body.replace('{{' + key + '}}', '')),
        'ja-JP',
        '限定価格',
      ),
    ).toThrow(key);
});
