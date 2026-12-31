import sanitize from 'sanitize-html';
import { z } from 'zod';
import { isLocale, type Locale } from '../i18n/locale';
import { campaignFooter, escapeMail } from './compliance';
export const languages = ['zh-CN', 'en-US'] as const;
const template = z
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
    templates: z
      .object({ 'zh-CN': template.optional(), 'en-US': template.optional() })
      .strict(),
  })
  .strict();
export const release = edition.extend({
  titles: z.object({ 'zh-CN': z.string(), 'en-US': z.string() }),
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
  if (!isLocale(locale)) throw new CampaignError(`${locale}: TEMPLATE_REQUIRED`);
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
  const source = copy.subject + ' ' + body;
  for (const key of Object.keys(values))
    if (!source.includes('{{' + key + '}}'))
      throw new CampaignError(`${locale}: {{${key}}}`);
  if (/[{}]/.test(source.replace(/\{\{(title|currency|code)\}\}/g, '')))
    throw new CampaignError(`${locale}: INVALID_VARIABLE`);
  const replace = (text: string, html: boolean) =>
    text.replace(/\{\{(title|currency|code)\}\}/g, (_, key: string) =>
      html ? escapeMail(values[key]) : values[key],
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
