import { localeCode } from '../i18n/publication';
import sanitize from 'sanitize-html';
import { z } from 'zod';
import { isLocale, type Locale } from '../i18n/locale';
import { campaignFooter, escapeMail } from './compliance';
export const languages = ['zh-CN', 'en-US'] as const;
export const template = z
  .object({
    subject: z
      .string()
      .trim()
      .min(1)
      .max(150)
      .regex(/^[^\r\n]+$/),
    body: z.string().trim().min(1).max(20000),
  })
  .strict();
export const edition = z
  .object({
    groupId: z.string().min(1),
    couponId: z.string().min(1),
    templates: z.record(localeCode, template),
  })
  .strict();
export const release = edition.extend({
  titles: z.record(localeCode, z.string()),
  amount: z.string().optional(),
  date: z.string().optional(),
  stamp: z.string(),
  country: z.string(),
  currency: z.string(),
  code: z.string(),
  origin: z.string(),
  site: z.string(),
  contact: z.string(),
});
export type Edition = z.infer<typeof edition>;
export class CampaignError extends Error {}
export const cleanBody = (html: string) =>
  sanitize(html, {
    allowedTags: [
      'p',
      'div',
      'br',
      'b',
      'strong',
      'i',
      'em',
      'u',
      'ul',
      'ol',
      'li',
      'h2',
      'h3',
      'span',
    ],
    allowedAttributes: {},
  });
export function renderCampaign(
  r: z.infer<typeof release>,
  locale: Locale,
  title: string,
  token?: string,
) {
  if (
    !localeCode.safeParse(locale).success ||
    !Object.hasOwn(r.templates, locale)
  )
    throw new CampaignError(`${locale}: TEMPLATE_REQUIRED`);
  const copy = r.templates[locale];
  if (!copy) throw new CampaignError(`${locale}: TEMPLATE_REQUIRED`);
  const body = cleanBody(copy.body);
  if (!sanitize(body, { allowedTags: [], allowedAttributes: {} }).trim())
    throw new CampaignError(`${locale}: BODY_REQUIRED`);
  const values: Record<string, string> = {
    title,
    currency: r.currency,
    code: r.code,
  };
  if (!isLocale(locale)) {
    if (!r.amount || !r.date) throw new CampaignError('OFFER_REQUIRED');
    values.amount = r.amount;
    values.date = r.date;
    // The protected marker reserves the mandatory, server-generated compliance footer.
    if (
      !body.includes('{{unsubscribe}}') ||
      body.split('{{unsubscribe}}').length !== 2 ||
      copy.subject.includes('{{unsubscribe}}')
    )
      throw new CampaignError('unsubscribe');
    values.unsubscribe = '';
  }
  const source = copy.subject + ' ' + body;
  for (const key of Object.keys(values))
    if (!source.includes('{{' + key + '}}'))
      throw new CampaignError(`${locale}: {{${key}}}`);
  if (
    /[{}]/.test(
      source.replace(
        /\{\{(title|currency|code|amount|date|unsubscribe)\}\}/g,
        '',
      ),
    )
  )
    throw new CampaignError(`${locale}: INVALID_VARIABLE`);
  if (isLocale(locale) && /\{\{(?:amount|date|unsubscribe)\}\}/.test(source))
    throw new CampaignError('INVALID_VARIABLE');
  const replace = (text: string, html: boolean) =>
    text.replace(
      /\{\{(title|currency|code|amount|date|unsubscribe)\}\}/g,
      (_, key: string) => (html ? escapeMail(values[key]) : values[key]),
    );
  const subject = replace(copy.subject, false);
  if (/[\r\n]/.test(subject) || subject.length > 200)
    throw new CampaignError(`${locale}: SUBJECT`);
  const link = `${r.origin}/${locale}/deals#offer-${encodeURIComponent(r.code)}`;
  const url = `${r.origin}/api/newsletter/unsubscribe?token=${token ? encodeURIComponent(token) : 'PREVIEW'}`;
  const footer = campaignFooter(locale, r.site, r.contact, url);
  const content = replace(body, true);
  const html = `${content}<p><a href="${escapeMail(link)}">${locale === 'zh-CN' ? '查看优惠' : 'View offer'} · ${r.country} / ${r.currency}</a></p>${footer.html}`;
  const text = [
    sanitize(content, { allowedTags: [], allowedAttributes: {} }),
    link,
    footer.text,
  ].join('\n');
  return { subject, html, text };
}
