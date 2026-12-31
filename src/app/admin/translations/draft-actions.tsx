'use client';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';
import { useState, useEffect } from 'react';
import { useI18n } from '@/hooks/use-i18n';
import { Button } from '@/components/ui/button';
import { allowedDraft } from '@/lib/i18n/draft-protection';
import type { Locale } from '@/lib/i18n/locale';
import type { inventory } from '@/lib/server/translation-inventory';

type Rows = Awaited<ReturnType<typeof inventory>>['rows'];
type Task = {
  key: string;
  batch: string;
  resource: string;
  field: string;
  attempts: number;
  paused: boolean;
  state: string;
  error: string | null;
  receipt: string | null;
  provider: string | null;
  usageUnits: number | null;
};
const url = '/api/admin/translations/tasks';
async function send(data: unknown): Promise<Task[]> {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!r.ok) throw Error();
  return r.json();
}
const active = (t: Task) => t.state === 'queued' || t.state === 'running';
const resumable = (t: Task) =>
  t.state === 'failed' &&
  !t.paused &&
  t.attempts < 3 &&
  t.receipt !== 'unknown' &&
  (t.error === 'RATE_LIMIT' ||
    (t.provider === 'fixture' &&
      ['FORMAT', 'TIMEOUT', 'UNAVAILABLE'].includes(t.error ?? '')));
export function DraftActions({
  locale,
  rows,
  refresh,
  center = false,
  disabled = false,
}: {
  locale: Locale;
  rows: Rows;
  refresh: () => void;
  center?: boolean;
  disabled?: boolean;
}) {
  const zh = useI18n().locale === 'zh-CN';
  const [enabled, setEnabled] = useState<boolean>();
  const [groups, setGroups] = useState<Task[][]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const fields = rows
    .filter(allowedDraft)
    .map(({ key, revision }) => ({ key, revision }));
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    fetch(`${url}?locale=${locale}`, { signal, cache: 'no-store' })
      .then(async r => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (signal.aborted) return;
        setEnabled(data.enabled);
        if (center) setGroups(data.batches);
      })
      .catch(() => {
        if (!signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [locale, center]);
  useEffect(() => {
    if (busy) return;
    const batches = groups.filter(group =>
      group.some(t => active(t) && (!t.paused || t.state === 'running')),
    );
    if (!batches.length) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const updates = await Promise.all(
          batches.map(async group => {
            const result = await fetch(
              `${url}?locale=${locale}&batch=${group[0].batch}`,
              { signal: controller.signal, cache: 'no-store' },
            );
            if (!result.ok) throw Error();
            return (await result.json()).batches[0] as Task[];
          }),
        );
        if (controller.signal.aborted) return;
        setGroups(old =>
          old.map(g => updates.find(u => u?.[0]?.batch === g[0].batch) ?? g),
        );
        if (updates.some(g => g && !g.some(active))) refresh();
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }, 1200);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [groups, locale, busy, refresh]);
  async function run(action = 'start', batch = crypto.randomUUID() as string) {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      const show = (tasks: Task[]) => {
        if (!tasks.length) throw Error();
        setGroups(old => [
          tasks,
          ...old.filter(g => g[0].batch !== tasks[0].batch),
        ]);
      };
      if (action === 'start') {
        for (let i = 0; i < fields.length; i += 500)
          show(
            await send({
              action,
              batch: i ? crypto.randomUUID() : batch,
              locale,
              fields: fields.slice(i, i + 500),
            }),
          );
      } else show(await send({ action, batch }));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  if (enabled === undefined && !error) {
    return (
      <LoadingRegion className="rounded-lg border p-3">
        <Skeleton className="h-5 w-64" />
      </LoadingRegion>
    );
  }
  return (
    <section className="space-y-2 rounded-lg border bg-white p-3 text-sm">
      {enabled === false ? (
        <p>
          {zh
            ? 'AI 未启用，可继续手工翻译。'
            : 'AI disabled. Manual translation is available.'}
        </p>
      ) : (
        enabled && (
          <>
            <Button
              type="button"
              disabled={disabled || busy || !fields.length}
              onClick={() => run()}
            >
              {zh ? '生成 AI 草稿' : 'Generate AI drafts'} · {locale} ·{' '}
              {fields.length}
            </Button>
            <p className="text-slate-600">
              {zh
                ? '仅处理缺译或过期字段。入队后可关页，不会自动发布。'
                : 'Missing or outdated fields only. You can leave after submission. Review before publishing.'}
            </p>
            {groups.map(tasks => {
              const done = tasks.filter(t => t.state === 'done').length;
              const failed = tasks.filter(t => t.state === 'failed');
              return (
                <div className="space-y-1 border-t pt-2" key={tasks[0].batch}>
                  <p className="break-all" role="status">
                    {tasks[0].batch.slice(0, 8)} ·{' '}
                    {zh
                      ? `成功 ${done} · 失败 ${failed.length} · 共 ${tasks.length}`
                      : `${done} succeeded · ${failed.length} failed · ${tasks.length} total`}
                  </p>
                  {failed.map(t => (
                    <p key={t.key} className="break-all text-amber-900">
                      {t.resource} · {t.field} · {t.error}
                      {t.receipt === 'unknown' &&
                        (zh
                          ? ' · 回执待核实，禁止重发'
                          : ' · Unknown receipt; do not resend')}
                      {t.error === 'STALE' &&
                        (zh ? ' · 请重新扫描' : ' · Rescan')}
                    </p>
                  ))}
                  {(tasks.some(active) ||
                    tasks.some(
                      t =>
                        t.paused &&
                        t.state === 'failed' &&
                        t.error !== 'LEGACY' &&
                        t.error !== 'UNKNOWN',
                    )) && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy || disabled}
                      onClick={() =>
                        run(
                          tasks.some(t => t.paused) ? 'resume' : 'pause',
                          tasks[0].batch,
                        )
                      }
                    >
                      {tasks.some(t => t.paused)
                        ? zh
                          ? '恢复批次'
                          : 'Resume batch'
                        : zh
                          ? '暂停批次'
                          : 'Pause batch'}
                    </Button>
                  )}
                  {tasks.some(resumable) && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy || disabled}
                      onClick={() => run('retry', tasks[0].batch)}
                    >
                      {zh ? '重试失败项 / 继续' : 'Retry failed / resume'}
                    </Button>
                  )}
                </div>
              );
            })}
          </>
        )
      )}
      {error && (
        <p role="alert">
          {zh
            ? '任务中断，请在翻译中心刷新后继续。'
            : 'Task interrupted. Reload the translation center to resume.'}
        </p>
      )}
    </section>
  );
}
