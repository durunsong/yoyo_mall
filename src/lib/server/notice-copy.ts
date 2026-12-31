import type { Prisma } from '@prisma/client';
import { orderMessageTemplate } from '../email-templates';
import type { Field } from '../i18n/coverage';
import { isLocale } from '../i18n/locale';
import { directory, type Entry } from '../i18n/publication';
import { version } from './catalog-content';
import { loadCatalogCopy } from './catalog-inventory';

type Event = Parameters<typeof orderMessageTemplate>[2];
type DB = Prisma.TransactionClient;
// Static prototypes only. Never feed rendered snapshots, tracking data or recipients to inventory.
const examples: Event[] = [
  { kind: 'paid', amount: 0, currency: 'USD' },
  { kind: 'refund', amount: 0, currency: 'USD' },
  { kind: 'shipped', carrier: '', tracking: '' },
  ...(['APPROVED', 'REJECTED', 'RECEIVED', 'DISPOSED'] as const).map(stage => ({
    kind: 'aftercare' as const,
    stage,
  })),
  ...(['IN_TRANSIT', 'DELAYED', 'DELIVERED'] as const).map(stage => ({
    kind: 'progress' as const,
    stage,
    tracking: '',
    time: '',
  })),
];
const key = (e: Event) =>
  'notice:' + e.kind + ('stage' in e ? '-' + e.stage : '');
export async function noticeFields(db: DB, target: Entry, resource?: string) {
  const { source, code: locale } = target;
  if (!isLocale(source) || isLocale(locale)) return [];
  const fields: Field[] = [];
  for (const e of examples) {
    if (resource && key(e) !== resource) continue;
    const { title } = orderMessageTemplate(source, '', e);
    const prefix = source === 'zh-CN' ? '订单' : 'Order';
    const suffix =
      e.kind === 'shipped'
        ? ' · {{carrier}} · {{tracking}}'
        : e.kind === 'progress'
          ? ` · {{tracking}} · ${source === 'zh-CN' ? '人工更新' : 'Manual update'} {{time}}`
          : e.kind === 'aftercare'
            ? ''
            : ' · {{amount}}';
    const message = `${prefix} #{{order}} · {{title}}${suffix}`;
    for (const [field, original] of Object.entries({ title, message }))
      fields.push({
        resource: key(e),
        owner: 'notice:global',
        field,
        locale,
        sourceLocale: source,
        original,
        context: key(e) + ' · ' + field,
        editor: '/admin/translations',
        sourceVersion: version([key(e), source, title, message]),
        required: true,
        published: false,
        text: '',
      });
  }
  return loadCatalogCopy(db, locale, fields);
}
export async function resolveNotice(
  db: DB,
  languages: ReturnType<typeof directory>,
  preference: string | null,
  transaction: string | null,
  order: string,
  event: Event,
) {
  const skipped: string[] = [];
  for (const locale of new Set([
    preference,
    transaction,
    languages.defaultLanguage,
  ])) {
    if (!locale || !languages.available.includes(locale)) continue;
    if (isLocale(locale))
      return { locale, ...orderMessageTemplate(locale, order, event), skipped };
    const target = languages.editable.find(e => e.code === locale)!;
    const rows = await noticeFields(db, target, key(event));
    if (
      rows.length !== 2 ||
      rows.some(
        r =>
          !r.published ||
          !r.text.trim() ||
          r.sourceVersion !== r.translatedFrom,
      )
    ) {
      skipped.push(locale);
      continue;
    }
    const { title, message } = Object.fromEntries(
      rows.map(r => [r.field, r.text]),
    );
    const vars: Record<string, string> = { order, title };
    if (event.kind === 'shipped')
      Object.assign(vars, { carrier: event.carrier, tracking: event.tracking });
    if (event.kind === 'progress')
      Object.assign(vars, { tracking: event.tracking, time: event.time });
    if ('amount' in event)
      vars.amount = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: event.currency,
        currencyDisplay: 'code',
      }).format(event.amount);
    return {
      locale,
      title,
      message: message.replace(/\{\{(\w+)\}\}/g, (_, name) => vars[name]),
      skipped,
    };
  }
  return null;
}
