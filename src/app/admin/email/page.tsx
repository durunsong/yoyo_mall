'use client';
import { OfferMail } from './offer-mail';
import { usePageRead } from '@/components/admin/page-refresh';
import { useState, useEffect, useRef, useContext } from 'react';
import { StorefrontContext } from '@/hooks/use-i18n';
import { EmailSkeleton } from '@/components/admin/admin-skeleton';
import { EmailRichTextEditor } from '@/components/admin/email/rich-text-editor';
import {
  SendHistoryTable,
  type EmailSendLog,
} from '@/components/admin/email/send-history-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { campaignLogs } from '@/lib/server/campaigns';
import type { Edition } from '@/lib/email/campaign-template';
type Listings = Awaited<ReturnType<typeof campaignLogs>>;
const locales = ['zh-CN', 'en-US'] as const;
const deliveryLabels: Record<string, string> = {
  READY: '待发送',
  SENT: '已发送',
  UNKNOWN: '待核对',
  FAILED: '发送失败',
  EXCLUDED: '已排除',
};
const defaults = {
  'zh-CN': {
    subject: '本期优惠：{{title}}',
    body: '<p>结算时使用 {{code}}，活动币种 {{currency}}。</p>',
  },
  'en-US': {
    subject: 'Your offer: {{title}}',
    body: '<p>Use {{code}} at checkout in {{currency}}.</p>',
  },
};
const empty: Edition = { groupId: '', couponId: '', templates: defaults };
export default function AdminEmailPage() {
  const zh = useContext(StorefrontContext).locale === 'zh-CN';
  const label = (cn: string, en: string) => (zh ? cn : en);
  const [edition, set] = useState<Edition>(empty),
    [data, show] = useState<Listings>(),
    [logs, history] = useState<EmailSendLog[]>([]);
  const [busy, lock] = useState(false),
    [message, say] = useState(''),
    [chosen, select] = useState(''),
    [accepted, accept] = useState(false);
  const requestId = useRef('');
  const current = data?.rows.find(r => r.id === chosen);
  const change = (value: Edition) => {
    set(value);
    requestId.current = '';
    say('');
    accept(false);
    select('');
  };
  async function load(signal?: AbortSignal) {
    const [campaigns, previous] = await Promise.allSettled(
      [
        '/api/admin/email/logs?campaigns=1',
        '/api/admin/email/logs?limit=10',
      ].map(async url => {
        const response = await fetch(url, { signal });
        if (!response.ok) throw Error('UNAVAILABLE');
        return response.json();
      }),
    );
    if (signal?.aborted) return;
    if (campaigns.status === 'rejected' || previous.status === 'rejected') {
      throw Error('UNAVAILABLE');
    }
    say(current => current === 'UNAVAILABLE' ? '' : current);
    history(previous.value.data.logs);
    show(campaigns.value);
  }
  const track = usePageRead();
  useEffect(() => {
    const controller = new AbortController();
    track(load(controller.signal).catch(() => {
      if (!controller.signal.aborted) say('UNAVAILABLE');
    }));
    return () => controller.abort();
  }, [track]);
  async function command(
    action: string,
    item?: { id: string; attempts: number },
  ) {
    if (busy) return;
    lock(true);
    say('');
    try {
      if (action === 'reload') {
        await load();
        return;
      }
      requestId.current ||= crypto.randomUUID();
      const id = action === 'preview' ? requestId.current : chosen;
      const body = {
        action,
        id,
        first: action === 'send' ? current?.first : undefined,
        ...(action === 'preview'
          ? { input: edition }
          : action === 'approve'
            ? { complianceAccepted: accepted }
            : item
              ? {
                  item: item.id,
                  attempt: action === 'retry' ? item.attempts : undefined,
                }
              : {}),
      };
      const response = await fetch('/api/admin/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) {
        say([result.error, result.field].filter(Boolean).join(' · '));
        return;
      }
      await load();
      select(id);
      accept(false);
      say(
        zh
          ? '已更新，请核对下方分语言记录。'
          : 'Updated. Check results by language below.',
      );
    } catch {
      say(
        zh
          ? '结果待核查，刷新记录后再操作。'
          : 'Check the log before retrying.',
      );
    } finally {
      lock(false);
    }
  }
  if (!data) {
    if (!message) return <EmailSkeleton />;
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3">
        {label('邮件数据加载失败', 'Could not load campaign data.')}
        <Button variant="outline" onClick={() => command('reload')}>
          {label('重试', 'Retry')}
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">
        {label('营销邮件', 'Campaign email')}
      </h1>
      <p>
        {label(
          '选择与活动市场一致的分组。预览固定模板版本与受众上限，审核后另行发送，每批最多 25 件。',
          'Choose a group in the offer market. Preview freezes the templates and audience. Review before sending up to 25 at a time.',
        )}
      </p>
      <fieldset
        disabled={busy}
        className="grid gap-4 sm:grid-cols-2 [&_select]:block [&_select]:w-full [&_select]:rounded [&_select]:border [&_select]:p-2"
      >
        <label>
          {label('活动', 'Offer')}
          <select
            name="offer"
            value={edition.couponId}
            onChange={e =>
              change({
                ...edition,
                couponId: e.target.value,
                templates: Object.fromEntries(
                  locales.flatMap(l =>
                    edition.templates[l] ? [[l, edition.templates[l]]] : [],
                  ),
                ),
              })
            }
          >
            <option value="">—</option>
            {data.offers.map(o => (
              <option key={o.id} value={o.id}>
                {o.code} · {o.currency}
              </option>
            ))}
          </select>
        </label>
        <label>
          {label('订阅分组', 'Audience')}
          <select
            name="group"
            value={edition.groupId}
            onChange={e => change({ ...edition, groupId: e.target.value })}
          >
            <option value="">—</option>
            {data.groups.map(g => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <p className="sm:col-span-2">
          {label('必填变量：', 'Required variables: ')}
          {'{{title}} · {{code}} · {{currency}}'} ·{' '}
          {label(
            '自动附上活动链接与个人退订入口。',
            'Offer and individual unsubscribe links are added automatically.',
          )}
        </p>
        {locales.map(l => {
          const copy = edition.templates[l];
          const update = (value: typeof copy | undefined) => {
            const templates = { ...edition.templates };
            if (value) templates[l] = value;
            else delete templates[l];
            change({ ...edition, templates });
          };
          return (
            <section key={l} className="min-w-0 space-y-3">
              <label>
                <input
                  type="checkbox"
                  checked={!!copy}
                  onChange={e =>
                    update(e.target.checked ? defaults[l] : undefined)
                  }
                />{' '}
                {l}
              </label>
              {copy && (
                <>
                  <label className="block">
                    {label('主题', 'Subject')} · {l}
                    <Input
                      name={l}
                      value={copy.subject}
                      onChange={e =>
                        update({ ...copy, subject: e.target.value })
                      }
                    />
                  </label>
                  <EmailRichTextEditor
                    value={copy.body}
                    restricted
                    label={label('正文', 'Body') + ' · ' + l}
                    onChange={body => update({ ...copy, body })}
                  />
                </>
              )}
            </section>
          );
        })}
        {edition.couponId && (
          <OfferMail key={edition.couponId} edition={edition} change={change} />
        )}
        <Button onClick={() => command('preview')}>
          {label('保存并预览', 'Save and preview')}
        </Button>
      </fieldset>
      <p role="status" className="break-words">
        {message === 'UNAVAILABLE' ? label('邮件数据加载失败', 'Could not load campaign data.') : message}
      </p>
      <section className="space-y-4 rounded-lg border p-4">
        <div className="flex flex-wrap gap-2">
          <label>
            {label('审核与投递记录', 'Review and delivery log')}
            <select
              className="block max-w-full rounded border p-2"
              value={chosen}
              disabled={busy}
              onChange={e => {
                select(e.target.value);
                accept(false);
                say('');
              }}
            >
              <option value="">—</option>
              {data.rows.map(r => (
                <option key={r.id} value={r.id}>
                  {r.code} · {r.subject} · {r.id.slice(0, 8)}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => command('reload')}
          >
            {label('刷新记录', 'Reload log')}
          </Button>
        </div>
        {current && (
          <>
            <h2 className="font-semibold">
              {current.country} · {current.currency} · {current.code} ·{' '}
              {data?.groups.find(g => g.id === current.groupId)?.name}
            </h2>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                change({
                  templates: current.templates,
                  couponId: current.couponId,
                  groupId: current.groupId,
                })
              }
            >
              {label('复用模板新建', 'Reuse templates')}
            </Button>
            {current.previews.map(p => (
              <details open key={p.locale}>
                <summary>
                  {p.locale} · {p.subject}
                </summary>
                <iframe
                  className="w-full rounded border"
                  sandbox=""
                  title={p.locale + ' ' + p.subject}
                  srcDoc={p.html}
                />
                <pre className="p-2 text-sm break-all whitespace-pre-wrap">
                  {p.text}
                </pre>
              </details>
            ))}
            {current.summary.map(s => (
              <p key={s.locale}>
                {s.locale} · {s.total} ·{' '}
                {Object.entries(s.counts)
                  .map(([k, n]) => `${deliveryLabels[k] ?? k}：${n}`)
                  .join(' · ')}
              </p>
            ))}
            {!current.reviewedAt ? (
              <div className="space-y-3">
                <label className="block">
                  <input
                    type="checkbox"
                    checked={accepted}
                    onChange={e => accept(e.target.checked)}
                  />{' '}
                  {label(
                    '已核对各语言版本、活动和订阅范围',
                    'I reviewed the languages, offer and consent scope',
                  )}
                </label>
                <Button
                  disabled={busy || !accepted}
                  onClick={() => command('approve')}
                >
                  {label('审核通过', 'Approve version')}
                </Button>
              </div>
            ) : (
              <Button
                disabled={busy || !current.summary.some(s => s.counts.READY)}
                onClick={() => command('send')}
              >
                {label('发送下一批', 'Send next batch')}
              </Button>
            )}
            {current.issues.map(item => (
              <div key={item.id} className="flex flex-wrap items-center gap-2">
                <span>
                  {item.locale} · {item.id.slice(-8)} ·{' '}
                  {deliveryLabels[item.state] ?? item.state} · 已尝试 {item.attempts} 次
                </span>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    command(item.state === 'FAILED' ? 'retry' : 'check', item)
                  }
                >
                  {item.state === 'FAILED'
                    ? label('重试失败件', 'Retry failed item')
                    : label('核对投递', 'Check receipt')}
                </Button>
              </div>
            ))}
          </>
        )}
      </section>
      <SendHistoryTable data={logs} onRefresh={() => command('reload')} />
    </div>
  );
}
