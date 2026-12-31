'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/hooks/use-i18n';
type Limits = {
  daily: number;
  monthly: number;
  concurrency: number;
  revision: number;
};
type Data = {
  budget: Limits | null;
  canManage: boolean;
  maximum: number | null;
  used: { daily: number; monthly: number; actual: number; pending: number };
  pending: {
    batch: string;
    key: string;
    lane: string;
    period: string;
    reserved: number;
    state: string;
    actual: number | null;
    locale: string;
  }[];
};
export function Budget() {
  const zh = useI18n().locale === 'zh-CN';
  const [data, set] = useState<Data>();
  const [busy, setBusy] = useState(false),
    [message, notify] = useState('');
  async function load(input?: Limits) {
    setBusy(true);
    notify('');
    try {
      const response = await fetch(
        '/api/admin/translations/budget',
        input
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(input),
            }
          : { cache: 'no-store' },
      );
      if (!response.ok) throw Error();
      set(await response.json());
      if (input) notify(zh ? '额度已保存' : 'Budget saved');
    } catch {
      notify(
        zh
          ? '请刷新核对权限与最新额度。'
          : 'Refresh to check access and current limits.',
      );
    } finally {
      setBusy(false);
    }
  }
  const limits = data?.budget ?? {
    daily: 0,
    monthly: 0,
    concurrency: 1,
    revision: 0,
  };
  return (
    <details
      className="rounded-lg border p-3 text-sm"
      onToggle={e => {
        if (e.currentTarget.open && !busy) void load();
      }}
    >
      <summary className="cursor-pointer font-semibold">
        {zh ? '翻译额度与对账' : 'Translation budget and receipts'}
      </summary>
      {data && (
        <div className="mt-3 space-y-3">
          <p>
            {zh
              ? 'UTC 自然日 / 月 · 实耗及预留'
              : 'UTC calendar day / month · actual + reserved'}
            : {data.used.daily} / {limits.daily} · {data.used.monthly} /{' '}
            {limits.monthly} units
          </p>
          <p>
            {zh ? '本月实耗' : 'Month actual'} {data.used.actual} ·{' '}
            {zh ? '预留' : 'Reserved'} {data.used.pending} ·{' '}
            {zh ? '单次上限' : 'Per call'} {data.maximum ?? '—'} units ·{' '}
            {zh
              ? '费率未知，不换算金额；缺上限时停止外呼。'
              : 'Rate unknown; no money conversion. Calls stop without a bound.'}
          </p>
          {data.canManage && (
            <form
              key={limits.revision}
              className="flex flex-wrap items-end gap-2"
              onSubmit={e => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                void load({
                  daily: Number(form.get('daily')),
                  monthly: Number(form.get('monthly')),
                  concurrency: Number(form.get('concurrency')),
                  revision: limits.revision,
                });
              }}
            >
              {(['daily', 'monthly', 'concurrency'] as const).map(k => (
                <label className="grid w-32 gap-1" key={k}>
                  {zh
                    ? {
                        daily: '日额度',
                        monthly: '月额度',
                        concurrency: '并发上限',
                      }[k]
                    : k}
                  <Input
                    required
                    name={k}
                    type="number"
                    defaultValue={limits[k]}
                    min={k === 'concurrency' ? 1 : 0}
                    max={k === 'concurrency' ? 4 : 2000000000}
                  />
                </label>
              ))}
              <Button disabled={busy}>{zh ? '保存额度' : 'Save budget'}</Button>
            </form>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => void load()}
          >
            {zh ? '刷新用量' : 'Refresh usage'}
          </Button>
          {data.pending.length > 0 && (
            <details>
              <summary>
                {zh ? '待核对 · 最近 50 条' : 'Unconfirmed · latest 50'}
              </summary>
              {data.pending.map(p => (
                <p className="break-all" key={p.batch + p.key}>
                  {p.state} · {p.actual ?? '—'} / {p.period} · {p.lane} ·{' '}
                  {p.locale} · {p.batch} / {p.key} · {p.reserved} units
                </p>
              ))}
            </details>
          )}
        </div>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
