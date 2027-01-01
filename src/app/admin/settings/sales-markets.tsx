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
  const [en, setEn] = useState(false);
  const t = (zh: string, english: string) => (en ? english : zh);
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
        setNotice(current => current === 'UNAVAILABLE' ? '' : current);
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
    SAVED: t('市场设置已更新', 'Market settings updated'),
    CONFLICT: t(
      '市场版本已变化，请重新加载。',
      'Market changed. Reload before editing.',
    ),
    DUPLICATE_COUNTRY: t('该国家已存在。', 'Country already exists.'),
    INVALID_OPTIONS: t(
      '请检查国家代码、语言和币种，默认币必须在允许列表内。',
      'Check country code, languages and currencies. Allow the default currency.',
    ),
    UNKNOWN_PRODUCT: t('请检查禁售商品 ID。', 'Check product IDs.'),
    UNKNOWN_CATEGORY: t('请检查禁售分类 ID。', 'Check category IDs.'),
    NOT_READY: t(
      '请检查已发布语言、配送线路和计价能力。',
      'Check languages, delivery and pricing.',
    ),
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
      lang={en ? 'en' : 'zh-CN'}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="market-heading" className="text-lg font-semibold">
          {t('销售市场', 'Sales markets')}
        </h2>
        <Button variant="ghost" onClick={() => setEn(!en)}>
          {t('English', '中文')}
        </Button>
      </div>
      <p className="text-muted-foreground">
        {t(
          '市场独立保存。店铺默认货币不会转换商品价格、运费或历史订单。',
          'Markets are saved separately. Store currency does not convert prices, fees or past orders.',
        )}
      </p>
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-end gap-2">
          {market && (
            <label className="max-w-md min-w-0 flex-[1_1_16rem]">
              {t('选择市场', 'Market')}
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
            {t('重新加载市场', 'Reload markets')}
          </Button>
        </div>
        {market && data && (
          <Editor
            key={`${market.id}-${market.salesRevision}`}
            market={market}
            languages={data.languages}
            t={t}
            write={input =>
              load({ id: market.id, revision: market.salesRevision, ...input })
            }
          />
        )}
        <details className="border-t pt-4">
          <summary className="cursor-pointer">
            {t('创建停用市场', 'Create inactive market')}
          </summary>
          <div className="mt-3 grid max-w-3xl gap-3 sm:grid-cols-[9rem_minmax(0,1fr)_10rem]">
            <label>
              {t('两位国家代码', 'Country code')}
              <Input
                value={country}
                onChange={e => setCountry(e.target.value)}
                maxLength={2}
              />
            </label>
            <label>
              {t('市场名称', 'Market name')}
              <Input value={name} onChange={e => setName(e.target.value)} />
            </label>
            <label>
              {t('运费原币', 'Fee currency')}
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
              {t(
                '复制语言和币种（不含费用、线路和审批）',
                'Copy languages and currencies only',
              )}
              <select
                className={selectClass}
                value={copyFrom}
                onChange={e => setCopyFrom(e.target.value)}
              >
                <option value="">{t('不复制', 'Do not copy')}</option>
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
              {t('创建市场', 'Create market')}
            </Button>
          </div>
        </details>
      </fieldset>
      <p role="status">
        {busy
          ? t('加载中…', 'Loading…')
          : notice &&
            (messages[notice] ??
              t(
                '未能确认结果，请重新加载后重试。',
                'Could not confirm changes. Reload and retry.',
              ))}
      </p>
    </section>
  );
}

function Editor({
  market: m,
  languages,
  t,
  write,
}: {
  market: Row;
  languages: string[];
  t: (zh: string, en: string) => string;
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
        {m.active ? t('可交易', 'Active') : t('不可交易', 'Unavailable')} ·{' '}
        {t('当前默认', 'Current default')} {m.live.preferred} ·{' '}
        {m.live.currencies.join(' / ')} · {t('运费原币', 'Fee currency')}{' '}
        {m.currency}
      </p>
      <div className="space-y-3">
        <h3 className="font-semibold">
          {m.draft
            ? t('市场草稿', 'Saved draft')
            : t('编辑市场', 'Edit market')}
        </h3>
        {choices(
          'currencies',
          currencies,
          t('允许交易币种', 'Allowed currencies'),
        )}
        <label className="block">
          {t('默认交易币种', 'Default currency')}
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
        {choices('languages', languages, t('市场语言', 'Languages'))}
        <RegionalEditor
          value={options.region}
          languages={options.languages}
          t={t}
          change={region => setOptions({ ...options, region })}
        />
        <div className="grid max-w-4xl gap-3 sm:grid-cols-2">
          <label>
            {t(
              '禁售商品 ID（逗号分隔）',
              'Blocked product IDs (comma separated)',
            )}
            <Input
              value={products}
              onChange={e => setProducts(e.target.value)}
            />
          </label>
          <label>
            {t(
              '禁售分类 ID（逗号分隔）',
              'Blocked category IDs (comma separated)',
            )}
            <Input
              value={categories}
              onChange={e => setCategories(e.target.value)}
            />
          </label>
        </div>
        <p className="break-words">
          {t('预览', 'Preview')} · {next.preferred} ·{' '}
          {next.currencies.join(' / ')} · {next.languages.join(' / ')}
        </p>
        <section
          aria-label={t('开通检查', 'Activation checks')}
          className="min-w-0 space-y-2 rounded border p-3 break-words"
        >
          <p>
            {t(
              '① 选择语言、币种并保存草稿 → ② 检查并修复 → ③ 复核后发布',
              '1. Save languages and currencies → 2. Check and fix → 3. Confirm publication',
            )}
          </p>
          <nav className="flex flex-wrap gap-3 underline">
            {[
              ['/admin/translations', t('补译', 'Translations')],
              ['/admin/products', t('商品定价', 'Pricing')],
              ['#market-shipping', t('配送', 'Delivery')],
              ['#market-fees', t('费用', 'Fees')],
              ['/admin/footer-config', t('政策审批', 'Policy review')],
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
            {t('预览并检查', 'Check preview')}
          </Button>
          {failed && (
            <p role="alert">
              {t('请重新加载市场后检查', 'Reload markets and check again')}
            </p>
          )}
          {!dirty && preview && (
            <div className="space-y-2" aria-live="polite">
              <p>
                {preview.country} · {preview.options.languages.join(' / ')} ·{' '}
                {preview.options.preferred} ·{' '}
                {preview.ready ? t('可发布', 'Ready') : t('已阻断', 'Blocked')}
              </p>
              {preview.summaries.map(s => (
                <p key={s.locale}>
                  {s.locale} · {t('语言包', 'Pack')} {s.covered}/{s.keys} ·{' '}
                  {t('已发布译文', 'Published')} {s.translated}/{s.total} ·{' '}
                  {s.examples.join(' / ')}
                </p>
              ))}
              <details>
                <summary>
                  {t('可售价格', 'Sale prices')} ({preview.prices.length})
                </summary>
                {preview.prices.map(p => (
                  <p key={p}>{p}</p>
                ))}
              </details>
              {preview.issues.map((i, index) => (
                <p key={index}>
                  {i.blocking
                    ? t('阻断', 'Blocked')
                    : t('回退警告', 'Fallback')}{' '}
                  · {i.reason}{' '}
                  <a className="underline" href={i.href}>
                    {t('修复', 'Fix')}
                  </a>
                </p>
              ))}
            </div>
          )}
        </section>
        {m.draft && !m.ready && (
          <p>
            {t(
              '暂不可发布。请核对已发布语言、启用线路、运费原币和计价策略。',
              'Draft only. Check published languages, routes, fee currency and pricing.',
            )}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => write({ action: 'draft', options: next })}
          >
            {t('保存市场草稿', 'Save market draft')}
          </Button>
          <Button
            disabled={dirty || !preview?.ready || checking}
            onClick={() => {
              write({ action: 'publish', digest: preview?.digest });
              setPreview(undefined);
            }}
          >
            {t('发布市场', 'Publish market')}
          </Button>
          {m.salesEnabled && (
            <Button
              variant="outline"
              disabled={dirty}
              onClick={() => write({ action: 'disable' })}
            >
              {t('停用市场', 'Disable market')}
            </Button>
          )}
        </div>
      </div>
      <fieldset className="border-t pt-2">
        <legend>
          {t('配送线路（立即生效）', 'Delivery routes (immediate)')}
        </legend>
        {!m.zones.length && <p>{t('暂无配送线路', 'No delivery routes')}</p>}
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
