'use client';
import type { Activation } from '@/lib/server/market-activation';
import { RegionalEditor } from './regional-editor';
import { usePageRead } from '@/components/admin/page-refresh';
import { SettingsSectionSkeleton } from '@/components/admin/admin-skeleton';
import { Skeleton } from '@/components/ui/skeleton';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SUPPORTED_CURRENCIES } from '@/lib/payments/stripe-transition';
import type { marketOptions } from '@/lib/server/sales-market';

type Options = ReturnType<typeof marketOptions>;
type Row = {
  id: string;
  countryCode: string;
  countryName: string;
  currency: string;
  salesEnabled: boolean;
  salesRevision: number;
  active: boolean;
  ready: boolean;
  live: Options;
  draft: Options | null;
  zones: { id: string; name: string; enabled: boolean }[];
};
type Directory = { markets: Row[]; languages: string[] };
const endpoint = '/api/admin/sales-markets';
const currencies = Object.keys(SUPPORTED_CURRENCIES);
const selectClass = 'block w-full rounded-md border bg-background p-2';
const list = (s: string) =>
  s
    .split(/[,，\n]/)
    .map(v => v.trim())
    .filter(Boolean);

async function fetchDirectory(signal?: AbortSignal): Promise<Directory> {
  const response = await fetch(endpoint, { signal });
  if (!response.ok) throw Error();
  return response.json();
}

export function SalesMarkets() {
  const [data, setData] = useState<Directory>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState('');
  const [copyFrom, setCopyFrom] = useState('');
  const [country, setCountry] = useState('');
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('USD');
  const market =
    data?.markets.find(m => m.countryCode === code) ?? data?.markets[0];
  async function load(input?: object) {
    setBusy(true);
    setNotice('');
    try {
      if (input) {
        const r = await fetch(endpoint, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        if (!r.ok) {
          setNotice((await r.json()).error || 'UNAVAILABLE');
          return;
        }
      }
      setData(await fetchDirectory());
      if (input) {
        if ('action' in input && input.action === 'create') {
          setCode(country.trim().toUpperCase());
          setCountry('');
          setName('');
          setCopyFrom('');
        }
        setNotice('SAVED');
      }
    } catch {
      setNotice('UNAVAILABLE');
    } finally {
      setBusy(false);
    }
  }
  const track = usePageRead();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const read = fetchDirectory(signal)
      .then(result => {
        if (signal.aborted) return;
        setNotice(current => (current === 'UNAVAILABLE' ? '' : current));
        setData(result);
      })
      .catch(() => {
        if (!signal.aborted) setNotice('UNAVAILABLE');
      })
      .finally(() => {
        if (!signal.aborted) setBusy(false);
      });
    track(read);
    return () => controller.abort();
  }, [track]);
  const messages: Record<string, string> = {
    SAVED: '市场设置已更新',
    CONFLICT: '市场版本已变化，请重新加载。',
    DUPLICATE_COUNTRY: '该国家已存在。',
    INVALID_OPTIONS: '请检查国家代码、语言和币种，默认币必须在允许列表内。',
    UNKNOWN_PRODUCT: '请检查禁售商品 ID。',
    UNKNOWN_CATEGORY: '请检查禁售分类 ID。',
    NOT_READY: '请检查已发布语言、配送线路和计价能力。',
  };
  if (busy && !data)
    return (
      <SettingsSectionSkeleton>
        <div className="flex flex-wrap items-end gap-2">
          <Skeleton className="h-10 max-w-md flex-[1_1_16rem]" />
          <Skeleton className="h-10 w-28" />
        </div>
        <Skeleton className="h-10 w-52" />
      </SettingsSectionSkeleton>
    );
  return (
    <section
      className="space-y-4 border-t pt-6 text-sm"
      aria-labelledby="market-heading"
    >
      <h2 id="market-heading" className="text-lg font-semibold">
        销售市场
      </h2>
      <p className="text-muted-foreground">
        各市场的设置需单独保存。更改店铺默认币种不会换算商品价格、运费或历史订单金额。
      </p>
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-end gap-2">
          {market && (
            <label className="max-w-md min-w-0 flex-[1_1_16rem]">
              选择市场
              <select
                className={selectClass}
                value={market.countryCode}
                onChange={e => {
                  setCode(e.target.value);
                  setNotice('');
                }}
              >
                {data?.markets.map(m => (
                  <option key={m.id} value={m.countryCode}>
                    {m.countryName} ({m.countryCode})
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button variant="outline" onClick={() => load()}>
            重新加载市场
          </Button>
        </div>
        {market && data && (
          <Editor
            key={`${market.id}-${market.salesRevision}`}
            market={market}
            languages={data.languages}
            write={input =>
              load({ id: market.id, revision: market.salesRevision, ...input })
            }
          />
        )}
        <details className="border-t pt-4">
          <summary className="cursor-pointer">创建停用市场</summary>
          <div className="mt-3 grid max-w-3xl gap-3 sm:grid-cols-[9rem_minmax(0,1fr)_10rem]">
            <label>
              两位国家代码
              <Input
                value={country}
                onChange={e => setCountry(e.target.value)}
                maxLength={2}
              />
            </label>
            <label>
              市场名称
              <Input value={name} onChange={e => setName(e.target.value)} />
            </label>
            <label>
              运费原币
              <select
                className={selectClass}
                value={currency}
                onChange={e => setCurrency(e.target.value)}
              >
                {currencies.map(c => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="max-w-md sm:col-span-3">
              复制语言和币种（不含费用、线路和审批）
              <select
                className={selectClass}
                value={copyFrom}
                onChange={e => setCopyFrom(e.target.value)}
              >
                <option value="">不复制</option>
                {data?.markets.map(m => (
                  <option key={m.id} value={m.id}>
                    {m.countryName} ({m.countryCode})
                  </option>
                ))}
              </select>
            </label>
            <Button
              variant="outline"
              className="sm:col-span-3 sm:justify-self-start"
              onClick={() =>
                load({
                  action: 'create',
                  countryCode: country,
                  copyFrom: copyFrom || undefined,
                  countryName: name,
                  currency,
                })
              }
            >
              创建市场
            </Button>
          </div>
        </details>
      </fieldset>
      <p role="status">
        {busy
          ? '加载中…'
          : notice && (messages[notice] ?? '未能确认结果，请重新加载后重试。')}
      </p>
    </section>
  );
}

function Editor({
  market: m,
  languages,
  write,
}: {
  market: Row;
  languages: string[];
  write: (input: object) => void;
}) {
  const [preview, setPreview] = useState<Activation>();
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  async function check() {
    setChecking(true);
    setFailed(false);
    setPreview(undefined);
    try {
      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'preview',
          id: m.id,
          revision: m.salesRevision,
        }),
      });
      if (!res.ok) throw Error();
      setPreview(await res.json());
    } catch {
      setFailed(true);
    } finally {
      setChecking(false);
    }
  }
  const original = m.draft ?? m.live;
  const [options, setOptions] = useState(original);
  const [products, setProducts] = useState(
    original.restrictedProducts.join(', '),
  );
  const [categories, setCategories] = useState(
    original.restrictedCategories.join(', '),
  );
  const next = {
    ...options,
    restrictedProducts: list(products),
    restrictedCategories: list(categories),
  };
  const dirty = JSON.stringify(next) !== JSON.stringify(original);
  function choices(
    field: 'currencies' | 'languages',
    values: string[],
    label: string,
  ) {
    const selected = options[field];
    return (
      <fieldset>
        <legend className="font-medium">{label}</legend>
        <div className="flex flex-wrap gap-x-5">
          {[...new Set([...values, ...selected])].map(v => (
            <label key={v} className="flex min-h-10 items-center gap-2">
              <input
                type="checkbox"
                checked={selected.includes(v)}
                onChange={e =>
                  setOptions({
                    ...options,
                    [field]: e.target.checked
                      ? [...selected, v]
                      : selected.filter(x => x !== v),
                  })
                }
              />
              {v}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <>
      <p className="bg-muted rounded-md p-3">
        {m.active ? '可交易' : '不可交易'} · 当前默认 {m.live.preferred} ·{' '}
        {m.live.currencies.join(' / ')} · 运费原币 {m.currency}
      </p>
      <div className="space-y-3">
        <h3 className="font-semibold">{m.draft ? '市场草稿' : '编辑市场'}</h3>
        {choices('currencies', currencies, '允许交易币种')}
        <label className="block">
          默认交易币种
          <select
            className={selectClass}
            value={options.preferred}
            onChange={e =>
              setOptions({ ...options, preferred: e.target.value })
            }
          >
            {currencies.map(c => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {choices('languages', languages, '市场语言')}
        <RegionalEditor
          value={options.region}
          languages={options.languages}
          change={region => setOptions({ ...options, region })}
        />
        <div className="grid max-w-4xl gap-3 sm:grid-cols-2">
          <label>
            禁售商品 ID（逗号分隔）
            <Input
              value={products}
              onChange={e => setProducts(e.target.value)}
            />
          </label>
          <label>
            禁售分类 ID（逗号分隔）
            <Input
              value={categories}
              onChange={e => setCategories(e.target.value)}
            />
          </label>
        </div>
        <p className="break-words">
          预览 · {next.preferred} · {next.currencies.join(' / ')} ·{' '}
          {next.languages.join(' / ')}
        </p>
        <section
          aria-label="开通检查"
          className="min-w-0 space-y-2 rounded border p-3 break-words"
        >
          <p>① 选择语言、币种并保存草稿 → ② 检查并修复 → ③ 复核后发布</p>
          <nav className="flex flex-wrap gap-3 underline">
            {[
              ['/admin/translations', '补译'],
              ['/admin/products', '商品定价'],
              ['#market-shipping', '配送'],
              ['#market-fees', '费用'],
              ['/admin/footer-config', '政策审批'],
            ].map(([href, label]) => (
              <a key={href} href={href}>
                {label}
              </a>
            ))}
          </nav>
          <Button
            variant="outline"
            disabled={dirty || !m.draft || checking}
            onClick={check}
          >
            预览并检查
          </Button>
          {failed && <p role="alert">请重新加载市场后检查</p>}
          {!dirty && preview && (
            <div className="space-y-2" aria-live="polite">
              <p>
                {preview.country} · {preview.options.languages.join(' / ')} ·{' '}
                {preview.options.preferred} ·{' '}
                {preview.ready ? '可发布' : '已阻断'}
              </p>
              {preview.summaries.map(s => (
                <p key={s.locale}>
                  {s.locale} · 语言包 {s.covered}/{s.keys} · 已发布译文{' '}
                  {s.translated}/{s.total} · {s.examples.join(' / ')}
                </p>
              ))}
              <details>
                <summary>可售价格 ({preview.prices.length})</summary>
                {preview.prices.map(p => (
                  <p key={p}>{p}</p>
                ))}
              </details>
              {preview.issues.map((i, index) => (
                <p key={index}>
                  {i.blocking ? '阻断' : '回退警告'} · {i.reason}{' '}
                  <a className="underline" href={i.href}>
                    修复
                  </a>
                </p>
              ))}
            </div>
          )}
        </section>
        {m.draft && !m.ready && (
          <p>暂不可发布。请核对已发布语言、启用线路、运费原币和计价策略。</p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => write({ action: 'draft', options: next })}
          >
            保存市场草稿
          </Button>
          <Button
            disabled={dirty || !preview?.ready || checking}
            onClick={() => {
              write({ action: 'publish', digest: preview?.digest });
              setPreview(undefined);
            }}
          >
            发布市场
          </Button>
          {m.salesEnabled && (
            <Button
              variant="outline"
              disabled={dirty}
              onClick={() => write({ action: 'disable' })}
            >
              停用市场
            </Button>
          )}
        </div>
      </div>
      <fieldset className="border-t pt-2">
        <legend>配送线路（立即生效）</legend>
        {!m.zones.length && <p>暂无配送线路</p>}
        {m.zones.map(z => (
          <label key={z.id} className="flex min-h-10 items-center gap-2">
            <input
              type="checkbox"
              disabled={dirty}
              checked={z.enabled}
              onChange={e =>
                write({
                  action: 'zone',
                  zoneId: z.id,
                  enabled: e.target.checked,
                })
              }
            />
            {z.name}
          </label>
        ))}
      </fieldset>
    </>
  );
}
