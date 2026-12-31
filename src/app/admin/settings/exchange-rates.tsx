'use client';
import { AdminFormSkeleton } from '@/components/admin/admin-skeleton';

import { AdminEmptyState } from '@/components/admin/empty-state';
import { UtcTime } from '@/components/ui/utc-time';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  SUPPORTED_CURRENCIES,
  paymentPrecision,
} from '@/lib/payments/stripe-transition';

const endpoint = '/api/admin/exchange-rates';
const currencies = Object.keys(SUPPORTED_CURRENCIES);
const selectClass = 'block w-full rounded-md border bg-background p-2';
type Terms = {
  base: string;
  target: string;
  rate: string;
  source: string;
  startsAt: string;
  endsAt: string;
  rounding: string;
  adjustment: string;
  ending: string;
  reversible: boolean;
};
type Version = Omit<Terms, 'ending'> & {
  operator: string;
  ending: string | null;
  id: string;
  pair: string;
  revision: number;
  precision: number;
  createdAt: string;
  restoredFrom: string | null;
};
const initial: Terms = {
  base: 'USD',
  target: 'CNY',
  rate: '',
  source: '',
  startsAt: '',
  endsAt: '',
  rounding: '',
  adjustment: '0',
  ending: '',
  reversible: false,
};
const errors: Record<string, string> = {
  NO_RATE: '没有生效的汇率',
  EXPIRED: '汇率已过期',
  DIRECTION_NOT_APPROVED: '未批准逆向换算',
  INVALID_INPUT: '请核对币种、汇率、时间和舍入方式',
  INVALID_POLICY: '请核对汇率、精度、调价和逆向授权',
  INVALID_AMOUNT: '金额超限或精度不符',
  CONFLICT: '版本已变化。请重新加载并核对最新策略。',
  DIRECTION_CONFLICT: '相反方向的汇率时间有重叠',
};
type Refresh = {
  pair: string;
  source: string;
  enabled: boolean;
  locked: boolean;
  revision: number;
  intervalSeconds: number;
  lifetimeSeconds: number;
  checkedAt: string | null;
  successAt: string | null;
  observedAt: string | null;
  failure: string | null;
};
type History = {
  versions: Version[];
  refresh: Refresh[];
  availableSource: string | null;
};
const messages: Record<string, string> = {
  SAVED: '已保存自动更新设置',
  PUBLISHED: '汇率已更新',
  DUPLICATE: '重复样本，未续期',
  STALE: '样本较旧或已过期',
  TIMEOUT: '数据源超时',
  INVALID: '样本无效',
  SOURCE_FAILED: '数据源请求失败',
  LOCKED: '人工锁定中',
  DISABLED: '已停用',
  NO_SOURCE: '尚未授权数据源',
  ...errors,
};
async function history(signal?: AbortSignal): Promise<History> {
  const response = await fetch(endpoint, { signal });
  if (!response.ok) throw Error();
  return response.json();
}
export function ExchangeRates() {
  const [state, setHistory] = useState<History>({
    versions: [],
    refresh: [],
    availableSource: null,
  });
  const { versions, refresh, availableSource } = state;
  const [terms, setTerms] = useState(initial);
  const [amount, setAmount] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const { base, target, startsAt, endsAt } = terms;
  const precision = paymentPrecision(target);
  const pair = [base, target].sort().join('/');
  const rows = versions.filter(row => row.pair === pair);
  const revision = rows[0]?.revision ?? 0;
  const config = refresh.find(row => row.pair === pair);
  async function update(values: Record<string, unknown>) {
    setBusy(true);
    setNotice('');
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...values,
          base,
          target,
          revision: config?.revision ?? 0,
        }),
      });
      const body = await response.json();
      setHistory(await history());
      setNotice(messages[body.result ?? body.error] ?? unavailable);
    } catch {
      setLoaded(false);
      setNotice(unavailable);
    } finally {
      setBusy(false);
    }
  }
  const unavailable = '无法确认结果，请重新加载后核对版本。';
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void history(signal)
      .then(rows => {
        if (!signal.aborted) {
          setHistory(rows);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (!signal.aborted) setNotice(unavailable);
      })
      .finally(() => {
        if (!signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, []);
  function patch(values: Partial<Terms>) {
    setTerms({ ...terms, ...values });
    setNotice('');
  }
  async function run(
    action: 'reload' | 'publish' | 'restore' | 'direct' | 'inverse',
    row?: Version,
  ) {
    setBusy(true);
    setNotice('');
    try {
      if (action === 'reload') {
        setHistory(await history());
        setLoaded(true);
        setTerms(initial);
        return;
      }
      const trial = action === 'direct' || action === 'inverse';
      if (!trial && (!startsAt || !endsAt))
        return setNotice('请填写生效和截止时间');
      const window = trial
        ? null
        : {
            startsAt: new Date(startsAt).toISOString(),
            endsAt: new Date(endsAt).toISOString(),
            revision,
          };
      const body = trial
        ? {
            amount,
            base: action === 'direct' ? base : target,
            target: action === 'direct' ? target : base,
          }
        : row
          ? {
              ...window,
              base: row.base,
              target: row.target,
              restoredFrom: row.id,
            }
          : { ...terms, ...window, precision, ending: terms.ending || null };
      const response = await fetch(endpoint, {
        method: trial ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) return setNotice(errors[result.error] ?? unavailable);
      if (trial) {
        const reference = result.versionId
          ? `v${result.revision} · ${result.direction === 'direct' ? '正向' : '逆向'} · 1 ${result.base} = ${result.rate} ${result.quote} · ${result.source} · ${result.adjustment}% · ${result.rounding} · ${result.precision} 位 · 尾数 ${result.ending ?? '无'}`
          : '同币恒等';
        setNotice(`${result.target} ${result.amount} · ${reference}`);
      } else {
        setHistory(await history());
        setNotice(
          `已发布 ${result.version.base} → ${result.version.target} v${result.version.revision}`,
        );
      }
    } catch {
      if (action !== 'direct' && action !== 'inverse') setLoaded(false);
      setNotice(unavailable);
    } finally {
      setBusy(false);
    }
  }
  if (busy && !loaded) return <AdminFormSkeleton />;
  return (
    <section
      aria-labelledby="rate-heading"
      className="space-y-4 border-t pt-6 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="rate-heading" className="text-lg font-semibold">
          手动汇率
        </h2>
        <Button variant="ghost" disabled={busy} onClick={() => run('reload')}>
          重新加载汇率
        </Button>
      </div>
      <p className="text-muted-foreground">
        时间按浏览器本地时区输入，截止时失效。发布仅保存汇率策略，不会改写商品或历史订单。
      </p>
      <fieldset disabled={busy || !loaded} className="min-w-0 space-y-4">
        <div className="grid max-w-3xl gap-3 sm:grid-cols-2">
          {(['base', 'target'] as const).map(k => (
            <label key={k}>
              {k === 'base' ? '原币' : '目标币'}
              <select
                className={selectClass}
                value={terms[k]}
                onChange={e => {
                  setTerms({ ...initial, base, target, [k]: e.target.value });
                  setNotice('');
                }}
              >
                {currencies.map(c => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          ))}
          <label>
            汇率（1 {base} 可兑换的 {target}）
            <Input
              value={terms.rate}
              inputMode="decimal"
              onChange={e => patch({ rate: e.target.value })}
            />
          </label>
          <label>
            汇率来源
            <Input
              value={terms.source}
              maxLength={150}
              onChange={e => patch({ source: e.target.value })}
            />
          </label>
          <label>
            生效时间
            <Input
              type="datetime-local"
              value={startsAt}
              onChange={e => patch({ startsAt: e.target.value })}
            />
          </label>
          <label>
            截止时间
            <Input
              type="datetime-local"
              value={endsAt}
              onChange={e => patch({ endsAt: e.target.value })}
            />
          </label>
          <label>
            调价比例（%）
            <Input
              className="max-w-48"
              value={terms.adjustment}
              onChange={e => patch({ adjustment: e.target.value })}
            />
          </label>
          <label>
            舍入方式（{precision} 位小数）
            <select
              className={selectClass}
              value={terms.rounding}
              onChange={e => patch({ rounding: e.target.value })}
            >
              <option value="">请选择</option>
              <option value="HALF_UP">四舍五入</option>
              <option value="DOWN">向下取整</option>
              <option value="UP">向上取整</option>
            </select>
          </label>
          <label>
            可选尾数（两位，向上补齐）
            <Input
              className="max-w-32"
              maxLength={2}
              disabled={!precision}
              value={terms.ending}
              onChange={e => patch({ ending: e.target.value })}
            />
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={terms.reversible}
              onChange={e => patch({ reversible: e.target.checked })}
            />
            批准逆向换算（仅限无调价、无尾数）
          </label>
        </div>
        <p>顺序：换算 → 调价 → 按目标币精度舍入 → 向上补齐尾数。</p>
        <Button
          disabled={base === target || !terms.rounding}
          onClick={() => run('publish')}
        >
          发布汇率 v{revision + 1}
        </Button>
        <div className="flex flex-wrap items-end gap-2 border-t pt-3">
          <label>
            试算金额
            <Input
              value={amount}
              inputMode="decimal"
              onChange={e => {
                setAmount(e.target.value);
                setNotice('');
              }}
            />
          </label>
          <Button variant="outline" onClick={() => run('direct')}>
            试算 {base} → {target}
          </Button>
          {base !== target && (
            <Button variant="outline" onClick={() => run('inverse')}>
              试算 {target} → {base}
            </Button>
          )}
        </div>
        <AutomaticRates
          key={`${pair}:${revision}:${config?.revision}`}
          config={config}
          source={availableSource}
          policy={rows[0]?.base === base ? revision : 0}
          update={update}
        />
        <p role="status" className="break-words">
          {busy ? '加载中…' : notice}
        </p>
        <details>
          <summary className="cursor-pointer">
            版本记录（{rows.length}）
          </summary>
          {loaded && !busy && rows.length === 0 && (
            <AdminEmptyState
              compact
              title="该货币对暂无版本记录"
              description="切换货币对查看其他记录，或在发布汇率后查看版本。"
            />
          )}
          {rows.length > 0 && (
            <p className="my-3">
              恢复将沿用所选版本的策略及方向，使用上方填写的新生效区间，生成新版本。
            </p>
          )}
          {rows.map(v => (
            <div key={v.id} className="space-y-1 border-t py-3 break-words">
              <p className="font-semibold">
                v{v.revision} · 1 {v.base} = {v.rate} {v.target} · {v.source}
              </p>
              <p className="text-muted-foreground text-sm">
                <UtcTime value={v.createdAt} /> UTC · {v.operator}{' '}
                {v.restoredFrom &&
                  `· 恢复自 v${rows.find(r => r.id === v.restoredFrom)?.revision}`}
              </p>
              <p>
                <UtcTime value={v.startsAt} /> → <UtcTime value={v.endsAt} />{' '}
                UTC
              </p>
              <p>
                {v.adjustment}% · {v.rounding} · {v.precision} 位 · 尾数{' '}
                {v.ending ?? '无'} · {v.reversible ? '允许逆向' : '仅正向'}
              </p>
              <Button variant="outline" onClick={() => run('restore', v)}>
                恢复 v{v.revision}
              </Button>
            </div>
          ))}
        </details>
      </fieldset>
    </section>
  );
}

function AutomaticRates({
  config,
  source,
  policy,
  update,
}: {
  config?: Refresh;
  source: string | null;
  policy: number;
  update: (values: Record<string, unknown>) => Promise<void>;
}) {
  const [frequency, setFrequency] = useState(
    String(config?.intervalSeconds ?? 3600),
  );
  const [lifetime, setLifetime] = useState(
    String(config?.lifetimeSeconds ?? 86400),
  );
  const [rate, setRate] = useState('');
  const [observedAt, setObservedAt] = useState('');
  const run = (timeout: boolean) =>
    update({ action: 'run', timeout, rate, observedAt });
  return (
    <section aria-label="自动更新" className="space-y-3 border-t pt-4">
      <h3 className="font-semibold">自动更新</h3>
      {config && (
        <>
          <p>
            {config.source} ·{' '}
            <strong>
              {!config.enabled
                ? '已停用'
                : config.locked
                  ? '人工锁定中'
                  : '已启用'}
            </strong>
          </p>
          <p className="break-words">
            上次成功：{config.successAt ?? '暂无'} · 样本时点：
            {config.observedAt ?? '暂无'} · 最近检查：
            {config.checkedAt ?? '暂无'}
          </p>
          {config.failure && (
            <p role="alert" className="text-destructive">
              {messages[config.failure] ?? '更新失败'}
              。原有效期未延长，请核对后补跑。
            </p>
          )}
        </>
      )}
      {!source ? (
        <p>尚未授权数据源，自动更新不可用。请继续维护手动汇率。</p>
      ) : !policy ? (
        <p>请先发布所选方向的手动策略。</p>
      ) : (
        <>
          <p>
            仅供隔离测试的模拟源，未接入正式供应商或生产调度。沿用最近的手动策略；手动发布或恢复将锁定自动更新。
          </p>
          <div className="grid max-w-sm gap-3 sm:grid-cols-2">
            <label>
              频率（秒）
              <Input
                type="number"
                min={1}
                max={86400}
                value={frequency}
                onChange={e => setFrequency(e.target.value)}
              />
            </label>
            <label>
              有效期（秒）
              <Input
                type="number"
                min={1}
                max={604800}
                value={lifetime}
                onChange={e => setLifetime(e.target.value)}
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() =>
                update({
                  action: 'enable',
                  intervalSeconds: Number(frequency),
                  lifetimeSeconds: Number(lifetime),
                  policyRevision: policy,
                })
              }
            >
              {config?.enabled ? '保存更新设置' : '启用模拟源'}
            </Button>
            {config?.enabled && (
              <Button
                variant="outline"
                onClick={() =>
                  update({ action: config.locked ? 'resume' : 'lock' })
                }
              >
                {config.locked ? '解锁并恢复自动' : '人工锁定'}
              </Button>
            )}
          </div>
          {config?.enabled && (
            <fieldset disabled={config.locked} className="min-w-0 max-w-md space-y-2">
              <label>
                样本时点（UTC）
                <Input
                  placeholder="2026-12-30T01:00:00Z"
                  value={observedAt}
                  onChange={e => setObservedAt(e.target.value)}
                />
              </label>
              <label>
                样本汇率
                <Input
                  inputMode="decimal"
                  value={rate}
                  onChange={e => setRate(e.target.value)}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => run(false)}>立即补跑</Button>
                <Button variant="outline" onClick={() => run(true)}>
                  模拟超时
                </Button>
              </div>
            </fieldset>
          )}
        </>
      )}
      {config?.enabled && (
        <Button variant="outline" onClick={() => update({ action: 'disable' })}>
          停用自动更新
        </Button>
      )}
    </section>
  );
}
