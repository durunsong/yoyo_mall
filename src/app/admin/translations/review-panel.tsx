'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { TranslationDecision } from '@prisma/client';
import type { ReviewRow } from '@/lib/server/translation-publish';
import type { Locale } from '@/lib/i18n/locale';
const url = '/api/admin/translations/review';
const commands = {
  approve: ['通过所选', 'Approve selected'],
  reject: ['驳回所选', 'Reject selected'],
  publish: ['发布所选', 'Publish selected'],
};
const errors: Record<string, string[]> = {
  ALIAS: ['同一市场的搜索别名已被其他目标使用', 'Search alias in use in this market'],
  REQUIRED: [
    '请先补齐名称或属性值',
    'Missing required name or attribute value',
  ],
  LOCKED: [
    '译文已保护，请先解除保护',
    'Unlock the protected translation first',
  ],
  POLICY: ['须先通过业务审批', 'Business approval required'],
  STALE: ['内容已变，请重新核对', 'Changed. Review again.'],
  REVIEW: ['请先核对候选稿和审核状态', 'Check candidate and approval'],
  PAGE: [
    '请先处理页面草稿或发布目标页面',
    'Resolve page drafts or publish the target page first',
  ],
  FORMAT: ['不符合字段格式', 'Invalid field format'],
};
export function ReviewPanel({
  locale,
  zh,
  rows,
  reload,
}: {
  locale: Locale;
  zh: boolean;
  rows: ReviewRow[];
  reload: () => void;
}) {
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState<{
    key: string;
    entries: TranslationDecision[];
  }>();
  const picked = rows.filter(r => selected[r.key] === r.revision);
  const label = zh ? 0 : 1;
  async function load(key: string) {
    setBusy(true);
    setHistory(undefined);
    try {
      const response = await fetch(`${url}?key=${key}`, { cache: 'no-store' });
      if (!response.ok) throw Error();
      setHistory({ key, entries: await response.json() });
    } catch {
      setMessage(zh ? '记录读取失败，请重试' : 'History unavailable. Retry.');
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    setBusy(true);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'refresh' }),
      });
      if (!response.ok) throw Error();
      const { pending } = await response.json();
      setMessage(`${zh ? '待刷新' : 'Refresh pending'}: ${pending}`);
      reload();
    } catch {
      setMessage(zh ? '刷新失败，请重试' : 'Refresh failed. Retry.');
    } finally {
      setBusy(false);
    }
  }
  async function submit(
    action: string,
    targets: ReviewRow[],
    version?: number,
  ) {
    setBusy(true);
    setMessage('');
    try {
      const fields = targets.map(({ key, revision }) => ({
        key,
        revision,
        version,
      }));
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale, fields, action }),
      });
      if (!response.ok) throw Error();
      const {
        results,
        pending,
      }: { pending: number; results: { key: string; error?: string }[] } =
        await response.json();
      const failed = results.flatMap(({ error }, i) =>
        error
          ? [
              `${targets[i].resource} · ${targets[i].field}: ${errors[error]?.[label] ?? error}`,
            ]
          : [],
      );
      const n = results.length - failed.length;
      setMessage(
        [
          zh
            ? `处理成功 ${n}，失败 ${failed.length}`
            : `Processed ${n}, failed ${failed.length}`,
          ...(pending
            ? [zh ? '已提交，缓存待刷新' : 'Committed, refresh pending']
            : []),
          ...failed,
        ].join(' · '),
      );
      setHistory(undefined);
      setSelected({});
    } catch {
      setMessage(
        zh ? '请重新扫描确认结果后再试' : 'Rescan to confirm before retrying.',
      );
    } finally {
      reload();
      setBusy(false);
    }
  }
  return (
    <details className="rounded-lg border bg-white p-4 text-sm">
      <summary className="cursor-pointer font-semibold">
        {zh ? '预览与审核' : 'Preview and review'} · {locale}
      </summary>
      <div className="my-3 flex flex-wrap items-center gap-2">
        {Object.entries(commands).map(([action, t]) => (
          <Button
            key={action}
            variant={action === 'publish' ? 'default' : 'outline'}
            disabled={busy || picked.length === 0}
            onClick={() => submit(action, picked)}
          >
            {t[label]}
          </Button>
        ))}
        <Button variant="outline" disabled={busy} onClick={refresh}>
          {zh ? '补偿缓存刷新' : 'Retry cache refresh'}
        </Button>
        <span>{picked.length} / 30</span>
      </div>
      <p role="status" className="break-all">
        {message}
      </p>
      {rows
        .filter(
          r =>
            r.candidate ||
            r.published ||
            r.locked ||
            (r.catalog && r.origin !== 'missing'),
        )
        .map(r => {
          const checked = selected[r.key] === r.revision;
          return (
            <section
              className="space-y-2 border-t py-3 break-all"
              key={r.key}
              data-review={r.key}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label>
                  <input
                    type="checkbox"
                    className="mr-2"
                    checked={checked}
                    disabled={
                      busy || !r.candidate || (!checked && picked.length >= 30)
                    }
                    onChange={() =>
                      setSelected(prev => ({
                        ...prev,
                        [r.key]: checked ? '' : r.revision,
                      }))
                    }
                  />
                  {r.resource} · {r.field}
                </label>
                {r.locked && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => submit('unlock', [r])}
                  >
                    {zh ? '解除保护' : 'Unlock translation'}
                  </Button>
                )}
                {r.stale && r.locked && (
                  <strong>
                    {zh
                      ? '原文已更改，待确认'
                      : 'Source changed. Confirm again.'}
                  </strong>
                )}
                <button
                  disabled={busy}
                  className="underline"
                  onClick={() => load(r.key)}
                >
                  {zh ? '版本记录' : 'Version history'}
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <p>
                  {zh ? '原文' : 'Source'}
                  <span className="block whitespace-pre-wrap">
                    {r.original}
                  </span>
                </p>
                <p>
                  {zh ? '线上' : 'Live'}
                  <span className="block whitespace-pre-wrap">
                    {r.published ? r.text : '—'}
                  </span>
                </p>
                <p>
                  {zh ? '候选' : 'Candidate'} · {r.review ?? '—'}
                  <span
                    className={`block whitespace-pre-wrap ${r.candidate && r.candidate !== r.text ? 'bg-amber-50 text-amber-950' : ''}`}
                  >
                    {r.candidate || '—'}
                  </span>
                </p>
              </div>
              {history?.key === r.key &&
                (history.entries.length ? (
                  history.entries.map(h => (
                    <div className="rounded bg-slate-50 p-2" key={h.id}>
                      <p>
                        #{h.id} · {h.action} · {h.origin} · {h.operator} ·{' '}
                        {new Date(h.createdAt).toLocaleString()}
                        {h.restoredFrom && ` ← #${h.restoredFrom}`}
                      </p>
                      <p>{h.text}</p>
                      {r.catalog &&
                        !r.candidate &&
                        h.text &&
                        h.text !== r.text &&
                        (['prior-draft', 'save'].includes(h.action) ||
                          (['publish', 'restore', 'prior', 'verify'].includes(
                            h.action,
                          ) &&
                            r.sourceVersion !== h.sourceVersion)) && (
                          <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => submit('recover', [r], h.id)}
                          >
                            {zh ? '恢复为待核对草稿' : 'Recover for review'} #
                            {h.id}
                          </Button>
                        )}
                      {['publish', 'restore', 'prior', 'verify'].includes(
                        h.action,
                      ) &&
                        h.text !== r.text &&
                        r.sourceVersion === h.sourceVersion &&
                        !r.candidate && (
                          <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => submit('restore', [r], h.id)}
                          >
                            {zh ? '恢复为新版本' : 'Restore as new version'} #
                            {h.id}
                          </Button>
                        )}
                    </div>
                  ))
                ) : (
                  <p>{zh ? '暂无版本记录' : 'No history yet'}</p>
                ))}
            </section>
          );
        })}
    </details>
  );
}
