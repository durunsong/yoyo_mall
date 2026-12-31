'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { TranslationBackfill } from '@prisma/client';
const labels: Record<string, string> = {
  total: '合计',
  published: '已发布',
  candidate: '候选',
  missing: '缺失',
  stale: '过期',
  failed: '失败',
  queued: '处理中',
  protected: '受保护',
  unknown: '来源待确认',
  excluded: '排除',
  fallback: '其中回退',
};
export function Backfill({ locale, kind }: { locale: string; kind: string }) {
  const [job, setJob] = useState<TranslationBackfill | null>();
  const [busy, setBusy] = useState(false),
    [message, notify] = useState('');
  const [after, cursor] = useState<string | null>();
  const url = `/api/admin/translations/backfill?locale=${encodeURIComponent(locale)}&kind=${kind}`;
  async function request(action: string, file?: File) {
    setBusy(true);
    notify('');
    try {
      if (file && file.size > 2000000) throw Error('文件超过 2 MB，请拆分。');
      const body = file
        ? { action, rows: JSON.parse(await file.text()) }
        : action === 'step'
          ? { action }
          : { action, revision: job?.revision ?? 0 };
      const read = action === 'read' || action === 'export';
      const res = await fetch(
        url +
          (action === 'export'
            ? '&export=1' + (after ? '&after=' + encodeURIComponent(after) : '')
            : ''),
        read
          ? { cache: 'no-store' }
          : {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
            },
      );
      if (!res.ok)
        throw Error(
          res.status === 409
            ? '请刷新进度并检查来源语及当前阶段。'
            : '请检查文件格式、语言和权限后重试。',
        );
      const data = await res.json();
      if (file)
        notify(
          data.results
            .map(
              (r: { line: number; result: string }) =>
                `第 ${r.line} 行：${r.result}`,
            )
            .join('；'),
        );
      else if (action === 'export') {
        const link = document.createElement('a');
        const blob = URL.createObjectURL(
          new Blob([JSON.stringify(data.rows, null, 2)], {
            type: 'application/json',
          }),
        );
        link.href = blob;
        link.download = `${kind}-${locale}.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(blob), 1000);
        cursor(data.next);
        notify(`导出 ${data.rows.length} 行。仅填写 text，其他列保持原样。`);
      } else setJob(data);
    } catch (e) {
      notify(
        e instanceof SyntaxError
          ? '请使用 JSON 数组。'
          : e instanceof Error
            ? e.message
            : '请求失败，请刷新进度。',
      );
    } finally {
      setBusy(false);
    }
  }
  const button = (action: string, name: string) => (
    <Button
      type="button"
      variant="outline"
      disabled={busy}
      onClick={() => request(action)}
    >
      {name}
    </Button>
  );
  const counts = (job?.totals ?? {}) as Record<string, number>;
  return (
    <section
      className="min-w-0 space-y-3 rounded-lg border p-4 text-sm break-words"
      aria-label="历史补译"
      aria-busy={busy}
    >
      <h2 className="font-semibold">
        历史补译 · {locale} · {kind==='notice'?'订单通知':kind==='marketing'?'活动与邮件':kind === 'service'?'导航与服务':kind === 'merch' ? '装修与公告' : kind === 'search' ? '搜索配置' : kind === 'product' ? '在售商品' : '启用分类'}
      </h2>
      <p>
        先在语言设置保存来源语。预估不生成译文；启动后仅补缺失和过期项。暂停扫描不取消已经入队的任务。重新预估可核对最新覆盖。
      </p>
      <div className="flex flex-wrap gap-2">
        {button('read', '刷新进度')}
        {job !== undefined &&
          job?.phase !== 'running' &&
          button('estimate', '重新预估')}
        {job?.phase === 'done' &&
          job.mode === 'estimate' &&
          button('queue', '启动补译')}
        {job?.phase === 'running' &&
          (job.paused ? (
            button('resume', '继续扫描')
          ) : (
            <>
              {button('pause', '暂停扫描')}
              {button('step', '处理下一批')}
            </>
          ))}
      </div>
      {job && (
        <>
          <p role="status">
            {job.source} → {locale} ·{' '}
            {job.mode === 'estimate' ? '预估' : '补译'} ·{' '}
            {job.paused
              ? '已暂停'
              : job.phase === 'done'
                ? '已完成'
                : job.phase === 'stale'
                  ? '已过期'
                  : '扫描中'}{' '}
            · {job.revision}
          </p>
          <dl className="flex flex-wrap gap-3">
            {Object.entries(labels).map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{counts[key] ?? 0}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {job === null && <p>暂无扫描记录</p>}
      <div className="flex flex-wrap gap-3">
        {button('export', after ? '导出下一批' : '导出缺项译稿')}
        <label>
          导入人工译稿（每次最多 100 行）
          <input
            className="block w-full max-w-md"
            type="file"
            accept=".json"
            disabled={busy}
            onChange={e => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void request('import', file);
            }}
          />
        </label>
      </div>
      <p role="status">{message}</p>
    </section>
  );
}
