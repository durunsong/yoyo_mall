'use client';
import { usePageRead } from '@/components/admin/page-refresh';
import {
  FormFields,
  SettingsSectionSkeleton,
} from '@/components/admin/admin-skeleton';
import { Skeleton } from '@/components/ui/skeleton';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
const labels = {
  taxRate: '税率',
  dutyRate: '关税率',
  insuranceRate: '保险费率',
  dutyThreshold: '关税门槛',
  quoteTtlSeconds: '报价有效期（秒）',
  source: '审批依据编号',
};
const keys = Object.keys(labels) as (keyof typeof labels)[];
type Terms = Record<keyof typeof labels, string>;
type Row = Partial<Terms> & {
  countryCode: string;
  id: string;
  currency: string;
  policyEdit: number;
  policyRevision: number;
  policyDraft: Terms | null;
  policyApproval: string | null;
};
const api = '/api/admin/landed-cost';
export function LandedCost() {
  const [list, set] = useState<Row[]>();
  const [id, pick] = useState('');
  const [notice, say] = useState('');
  const [busy, wait] = useState(false);
  const [version, refresh] = useState(0);
  const track = usePageRead();
  useEffect(() => {
    const ac = new AbortController();
    const read = fetch(api, { signal: ac.signal })
      .then(r => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(d => {
        if (ac.signal.aborted) return;
        say(current => current === '请刷新重试' ? '' : current);
        set(d.markets);
      })
      .catch(() => {
        if (!ac.signal.aborted) say('请刷新重试');
      });
    track(read);
    return () => ac.abort();
  }, [version, track]);
  if (!list && !notice)
    return (
      <SettingsSectionSkeleton>
        <Skeleton className="h-10 w-48" />
        <FormFields count={6} className="grid max-w-3xl gap-2 sm:grid-cols-3" />
      </SettingsSectionSkeleton>
    );
  const row = list?.find(r => r.id === id) ?? list?.[0];
  const draft = row?.policyDraft;
  async function save(form?: FormData) {
    if (!row || busy) return;
    wait(true);
    say('');
    try {
      const r = await fetch(api, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: row.id,
          policyEdit: row.policyEdit,
          action: form ? 'draft' : 'approve',
          terms: form
            ? {
                ...Object.fromEntries(form),
                quoteTtlSeconds: Number(form.get('quoteTtlSeconds')),
              }
            : undefined,
        }),
      });
      const d = await r.json();
      if (!r.ok) return say(d.error);
      say(form ? '已保存草稿，未生效' : '已核准，配送说明须重新审批');
      refresh(n => n + 1);
    } catch {
      say('请求失败，请刷新确认');
    } finally {
      wait(false);
    }
  }
  return (
    <section aria-label="到手价政策" className="space-y-3 border-t pt-4">
      <h3 className="font-semibold">到手价政策</h3>
      <p className="text-muted-foreground text-sm">
        费率填小数（如
        0.05）。按券前商品小计分别计算，超过门槛才计关税。日元须为整数，其他交易币四舍五入到分。保存后须单独核准，试算请用国际配送中的已发布运费。
      </p>
      <label>
        政策市场
        <select
          value={row?.id ?? ''}
          className="ml-2 rounded border p-2"
          onChange={e => {
            pick(e.target.value);
            say('');
          }}
        >
          {list?.map(m => (
            <option key={m.id} value={m.id}>
              {m.countryCode} · {m.currency}
            </option>
          ))}
        </select>
      </label>
      {row && (
        <>
          <p>
            生效版本 {row.policyRevision} · {row.policyApproval ?? '原市场配置'}{' '}
            ·{' '}
            {keys
              .slice(0, -1)
              .map(k => `${labels[k]} ${row[k] ?? '未配置'}`)
              .join(' / ')}
          </p>
          <form
            key={`${row.id}:${row.policyEdit}`}
            onSubmit={e => {
              e.preventDefault();
              void save(new FormData(e.currentTarget));
            }}
          >
            <fieldset disabled={busy} className="grid min-w-0 max-w-3xl gap-2 sm:grid-cols-3">
              {keys.map(k => (
                <label key={k}>
                  {labels[k]}
                  <Input
                    name={k}
                    required
                    defaultValue={(draft ?? row)[k] ?? ''}
                  />
                </label>
              ))}
              <Button type="submit">保存政策草稿</Button>
            </fieldset>
          </form>
          {draft && (
            <div className="space-y-2 rounded border p-3">
              <p>
                待核准 · {keys.map(k => `${labels[k]} ${draft[k]}`).join(' / ')}
              </p>
              <Button disabled={busy} onClick={() => save()}>
                核准上述已保存版本
              </Button>
            </div>
          )}
        </>
      )}
      <p role="status">{notice}</p>
    </section>
  );
}
