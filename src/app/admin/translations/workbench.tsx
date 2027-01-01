'use client';
import Link from 'next/link';
import { usePageRead } from '@/components/admin/page-refresh';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';
import { DraftActions } from '../translations/draft-actions';
import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/hooks/use-i18n';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import type { Locale } from '@/lib/i18n/locale';
import type { inventory } from '@/lib/server/translation-inventory';
export const labels: Record<string, [string, string]> = {
  missing: ['缺译', 'Missing'],
  draft: ['草稿', 'Draft'],
  approved: ['已通过', 'Approved'],
  rejected: ['已驳回', 'Rejected'],
  pending: ['待审', 'Pending review'],
  stale: ['已过期', 'Outdated'],
  unverified: ['待确认', 'Unverified'],
  published: ['已发布', 'Published'],
};
type Report = Awaited<ReturnType<typeof inventory>> & {
  dictionary: boolean;
  scan?: { next?: string | null };
};
const endpoint = (locale: Locale) => `/api/admin/translations?locale=${locale}`;
export function useInventory(
  locale: Locale,
  key?: string,
  scope = '',
  keep = false,
) {
  const [data, setData] = useState<{
    url: string;
    report?: Report;
    failed?: boolean;
  }>();
  const [attempt, setAttempt] = useState(0);
  const url =
    endpoint(locale) +
    scope +
    (key ? '&key=' + encodeURIComponent(key) : '') +
    '&scan=' +
    attempt;
  const track = usePageRead();
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    const read = fetch(url, { signal, cache: 'no-store' })
      .then(async r => {
        if (!r.ok) throw Error();
        const report = await r.json();
        if (!signal.aborted) setData({ url, report });
      })
      .catch(() => {
        if (!signal.aborted)
          setData(old => ({
            url,
            report: keep ? old?.report : undefined,
            failed: true,
          }));
      });
    track(read);
    return () => controller.abort();
  }, [url, keep, track]);
  return {
    result: data?.url === url || keep ? data?.report : undefined,
    error: data?.url === url && (!data.report || !!data.failed),
    reload: useCallback(() => setAttempt(n => n + 1), []),
  };
}
export function Workbench({ id, locale }: { id: string; locale: Locale }) {
  const zh = useI18n().locale === 'zh-CN';
  const owner = useSearchParams()?.get('owner');
  const [kind, resourceId] = owner?.split(':') ?? [];
  const scope =
    kind && resourceId
      ? `&scope=preparation&kind=${encodeURIComponent(kind)}&id=${encodeURIComponent(resourceId)}`
      : '';
  const { result, error, reload } = useInventory(locale, id, scope);
  const row = result?.rows[0];
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [draft, setDraft] = useState<{ text: string; revision: string }>();
  const changed = draft && draft.revision !== row?.revision;
  async function submit(action: string) {
    if (!row || busy || changed) return;
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch(endpoint(locale) + scope, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: row.key,
          revision: row.revision,
          action,
          text: action === 'draft' ? draft?.text : undefined,
        }),
      });
      if (!res.ok) {
        setMessage(
          res.status === 409
            ? zh
              ? '内容已变化，请重新核对'
              : 'Content changed. Review again.'
            : zh
              ? '未保存，请重试'
              : 'Not saved. Try again.',
        );
        return;
      }
      setMessage(
        action === 'draft'
          ? zh
            ? '已保存候选'
            : 'Candidate saved'
          : action === 'verify'
            ? zh
              ? '已确认来源'
              : 'Source verified'
            : zh
              ? '发布成功'
              : 'Published successfully',
      );
      setDraft(undefined);
      reload();
    } catch {
      setMessage(zh ? '网络异常，请重试' : 'Network error. Retry.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="mb-5 space-y-3 rounded-lg border bg-white p-4 text-sm"
      aria-label={zh ? '字段翻译' : 'Field translation'}
    >
      <Link className="underline" href="/admin/translations">
        {zh ? '返回翻译中心' : 'Back to translation center'}
      </Link>
      {error || (result && !row) ? (
        <p role="alert">
          {zh ? '未找到可译字段，请重新扫描' : 'Field unavailable. Rescan.'}
        </p>
      ) : row ? (
        <>
          <h2 className="font-semibold break-all">
            {row.resource} · {row.field} · {locale}
          </h2>
          {row.locked && (
            <strong>
              {zh ? '已保护' : 'Protected'} · {row.origin}
            </strong>
          )}
          {(row.stale ||
            row.status === 'stale' ||
            row.status === 'unverified') && (
            <p>
              {zh
                ? '请核对原文并重新确认'
                : 'Check the source and confirm again'}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <p className="break-all">
              {zh ? '原文' : 'Source'}: {row.original || '—'}
            </p>
            <p className="break-all">
              {zh ? '当前译文' : 'Current translation'}: {row.text || '—'}
            </p>
          </div>
          {!scope && (
            <DraftActions
              key={row.key}
              locale={locale}
              rows={[row]}
              refresh={reload}
              disabled={busy || draft !== undefined}
            />
          )}
          <label className="block">
            {zh ? '人工译文' : 'Manual translation'}
            <textarea
              className="block w-full rounded border p-3"
              rows={3}
              disabled={busy}
              readOnly={changed}
              value={draft?.text ?? (row.candidate || row.text)}
              onChange={e =>
                setDraft({ text: e.target.value, revision: row.revision })
              }
            />
          </label>
          {changed && (
            <p role="alert">
              {zh
                ? '内容已变化，请重新核对。'
                : 'Content changed. Review again.'}
              <Button
                type="button"
                variant="outline"
                onClick={() => setDraft(undefined)}
              >
                {zh ? '载入最新版' : 'Load latest'}
              </Button>
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" disabled={busy} onClick={reload}>
              {zh ? '重新加载最新版本' : 'Reload latest version'}
            </Button>
            <Button
              disabled={busy || changed || !draft?.text.trim()}
              onClick={() => submit('draft')}
            >
              {zh ? '保存候选' : 'Save candidate'}
            </Button>
            {!scope &&
              row.catalog &&
              row.candidate &&
              row.review === 'draft' &&
              !row.stale && (
                <Button
                  disabled={busy || draft !== undefined}
                  onClick={() => submit('publish')}
                >
                  {zh ? '核对并发布' : 'Review and publish'}
                </Button>
              )}
            {!scope && row.published && row.original && !row.candidate && (
              <Button
                disabled={busy || draft !== undefined}
                onClick={() => submit('verify')}
              >
                {zh ? '确认当前译文来源' : 'Verify live translation'}
              </Button>
            )}
          </div>
        </>
      ) : (
        <LoadingRegion className="space-y-3">
          <Skeleton className="h-5 w-52" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-5 w-3/4" />
          </div>
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-22" />
          <Skeleton className="h-10 w-36" />
        </LoadingRegion>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
