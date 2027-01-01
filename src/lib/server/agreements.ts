import sanitize from 'sanitize-html';
import { isAgreement, maxAgreementBytes } from '../agreements';

// Only imported documents carry this wrapper. Existing text is never interpreted as markup.
export function cleanAgreement(body: string) {
  if (!body.startsWith('<article>')) return body;
  const html = sanitize(body, {
    nonTextTags: [
      'head',
      'script',
      'style',
      'textarea',
      'option',
      'iframe',
      'object',
      'svg',
      'math',
    ],
    allowedTags: [
      'section',
      'figure',
      'p',
      'br',
      'hr',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'ul',
      'ol',
      'li',
      'strong',
      'b',
      'i',
      'em',
      'u',
      's',
      'del',
      'sup',
      'sub',
      'blockquote',
      'pre',
      'code',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'img',
    ],
    allowedAttributes: {
      img: ['src', 'alt'],
      td: ['colspan', 'rowspan'],
      th: ['colspan', 'rowspan'],
      ol: ['start'],
    },
    allowedSchemesByTag: { img: ['data'] },
    exclusiveFilter: frame =>
      frame.tag === 'img' &&
      !/^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(
        frame.attribs.src ?? '',
      ),
    nestingLimit: 30,
  }).trim();
  if (!html.includes('<img ') && !html.replace(/<[^>]*>|&nbsp;/g, '').trim())
    return '';
  return '<article>' + html + '</article>';
}

export function releaseDraft(slug: string, values: string[]) {
  if (!isAgreement(slug))
    return values.every(s => s.length <= 5000) ? values : [];
  if (Buffer.byteLength(values.join('')) > maxAgreementBytes) return [];
  const draft = values.map(cleanAgreement);
  return Buffer.byteLength(draft.join('')) <= maxAgreementBytes ? draft : [];
}
