'use client';
import { usePageRead } from '@/components/admin/page-refresh';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';
import { useState, useEffect } from 'react';
import { useI18n } from '@/hooks/use-i18n';
import { Button } from '@/components/ui/button';
import { allowedDraft, prepareCopy } from '@/lib/i18n/draft-protection';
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
  priority: number;
  decisionId: number | null;
  updatedAt: string;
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
  productId,
  center = false,
  disabled = false,
}: {
  locale: Locale;
  rows: Rows;
  refresh: () => void;
  productId?: string;
  center?: boolean;
  disabled?: boolean;
}) {
  const zh = useI18n().locale === 'zh-CN';
  const [maximum, setMaximum] = useState<number | null>();
  const [enabled, setEnabled] = useState<boolean>();
  const [groups, setGroups] = useState<Task[][]>([]);
  const [pending, setPending] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const fields = rows
    .filter(r => (productId ? prepareCopy(r) : allowedDraft(r)))
    .map(({ key, revision }) => ({ key, revision }));
  const track = usePageRead();
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    const read = fetch(
      `${url}?locale=${locale}${productId ? '&productId=' + encodeURIComponent(productId) : ''}`,
      { signal, cache: 'no-store' },
    )
      .then(async r => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (signal.aborted) return;
        setError(false);
        setEnabled(data.enabled);
        setMaximum(data.maximum);
        setPending(data.pendingIntents ?? 0);
        if (center || productId) setGroups(data.batches);
      })
      .catch(() => {
        if (!signal.aborted) setError(true);
      });
    track(read);
    return () => controller.abort();
  }, [locale, center, productId, track]);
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
  async function run(
    action = 'start',
    batch = crypto.randomUUID() as string,
    selected?: Rows,
    key?: string,
  ) {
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
        const targets =
          selected?.map(({ key, revision }) => ({ key, revision })) ?? fields;
        for (let i = 0; i < targets.length; i += 500)
          show(
            await send({
              action,
              batch: i ? crypto.randomUUID() : batch,
              locale,
              productId,
              retranslate: !!selected,
              fields: targets.slice(i, i + 500),
            }),
          );
      } else show(await send({ action, batch, key }));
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
      {pending > 0 && (
        <p role="status">
          {zh ? '待调度的保存记录' : 'Saved changes awaiting scheduling'} ·{' '}
          {pending}
        </p>
      )}
      {enabled === false ? (
        <p>
          {zh
            ? 'AI 未启用，可继续手工翻译。'
            : 'AI disabled. Manual translation is available.'}
        </p>
      ) : (
        enabled && (
          <>
            <p>
              {zh ? '本次范围' : 'Selection'} · {locale} · {fields.length} ·{' '}
              {zh ? '首次调用预估上限' : 'First attempt estimate up to'}{' '}
              {maximum ? maximum * fields.length : '—'} units
            </p>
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
            {productId && (
              <details>
                <summary>
                  {zh
                    ? '发布前补缺与单项重译'
                    : 'Prepare before publishing or retranslate'}
                </summary>
                <Button
                  type="button"
                  disabled={disabled || busy || !fields.length}
                  onClick={() => run()}
                >
                  {zh ? '补齐当前语言缺译' : 'Fill gaps for this language'}
                </Button>
                {rows
                  .filter(r => prepareCopy(r, true))
                  .map(r => (
                    <div key={r.key} className="break-words">
                      {r.context} · {r.original.slice(0, 50)}{' '}
                      <Button
                        variant="outline"
                        type="button"
                        disabled={disabled || busy}
                        onClick={() => run('start', crypto.randomUUID(), [r])}
                      >
                        {zh ? '重译' : 'Retranslate'} · {locale}
                      </Button>
                    </div>
                  ))}
              </details>
            )}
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
                  {Array.from(
                    new Set(tasks.map(t => t.resource.split(':')[0])),
                  ).map(kind => {
                    const rows = tasks.filter(
                      t => t.resource.split(':')[0] === kind,
                    );
                    const count = (state: string) =>
                      rows.filter(t => t.state === state).length;
                    const reused = rows.filter(t => t.decisionId).length;
                    const stale = rows.filter(t => t.error === 'STALE').length;
                    const unknown = rows.filter(
                      t =>
                        t.receipt === 'unknown' ||
                        (!t.decisionId &&
                          t.usageUnits === null &&
                          t.receipt !== 'rejected' &&
                          !active(t) &&
                          t.error !== 'STALE'),
                    ).length;
                    return (
                      <p key={kind} className="break-words">
                        {locale} · {kind} · {zh ? '共' : 'Total'} {rows.length}{' '}
                        · {zh ? '队列' : 'Queued'} {count('queued')} ·{' '}
                        {zh ? '执行' : 'Running'} {count('running')} ·{' '}
                        {zh ? '成功' : 'Done'} {count('done')} ·{' '}
                        {zh ? '其中复用' : 'Reused'} {reused} ·{' '}
                        {zh ? '过期' : 'Stale'} {stale} ·{' '}
                        {zh ? '其他失败' : 'Other failures'}{' '}
                        {count('failed') - stale} · {zh ? '实耗' : 'Actual'}{' '}
                        {rows.reduce((n, t) => n + (t.usageUnits ?? 0), 0)}{' '}
                        units · {zh ? '未知' : 'Unknown'} {unknown}
                      </p>
                    );
                  })}
                  {tasks.some(t => t.error === 'BUDGET' && t.paused) && (
                    <p>
                      {zh
                        ? '额度不足或缺少上限，请核对额度后恢复。'
                        : 'Budget unavailable. Check limits before resuming.'}
                    </p>
                  )}
                  {tasks.some(
                    t =>
                      active(t) &&
                      !t.paused &&
                      Date.now() - Date.parse(t.updatedAt) > 300000,
                  ) && (
                    <p>
                      {zh
                        ? '任务停滞，请检查执行器。'
                        : 'Task stalled. Check the worker.'}
                    </p>
                  )}
                  {tasks.some(t => t.state === 'queued' && t.priority < 20) && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy || disabled}
                      onClick={() => run('priority', tasks[0].batch)}
                    >
                      {zh ? '提高优先级' : 'Raise priority'}
                    </Button>
                  )}
                  {failed.map(t => (
                    <p key={t.key} className="break-all text-amber-900">
                      {t.resource} · {t.field} · {t.error}
                      {resumable(t) && (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={busy || disabled}
                          onClick={() =>
                            run('retry', t.batch, undefined, t.key)
                          }
                        >
                          {zh ? '重试此项' : 'Retry this field'}
                        </Button>
                      )}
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
