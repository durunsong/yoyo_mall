'use client';
import { FormFields } from '@/components/admin/admin-skeleton';
import { LoadingRegion } from '@/components/ui/skeleton';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { UnitQuote } from '@/lib/server/market-prices';

type Row = {
  unit: string;
  sku: string;
  original: string;
  price: string;
  comparePrice: string;
  enabled: boolean;
  revision: number;
  quote: UnitQuote;
};
type Snapshot = {
  markets: { id: string; name: string; currencies: string[] }[];
  marketId?: string;
  currency?: string;
  units?: Row[];
};
const api = '/api/admin/market-prices';
const sources = { exchange: '汇率换算', base: '原价', override: '指定价' };
export function MarketPriceEditor({ productId }: { productId: string }) {
  const [data, setData] = useState<Snapshot>();
  const [row, setRow] = useState<Row>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const market = data?.markets.find(m => m.id === data.marketId);
  async function load(marketId = '', currency = '', save = false) {
    setBusy(true);
    setMessage('');
    try {
      if (save && row) {
        const { unit, price, comparePrice, enabled, revision } = row;
        const result = await fetch(api, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            unit,
            price: price.trim() || null,
            comparePrice: comparePrice.trim() || null,
            enabled,
            revision,
            marketId,
            currency,
            productId,
          }),
        });
        if (!result.ok) {
          setMessage(
            result.status === 409
              ? '价目已变更，请重新加载后再编辑。'
              : result.status === 400
                ? '请检查市场和币种精度，划线价必须高于指定售价。'
                : '保存失败，请重新加载核对。',
          );
          return;
        }
      }
      const params = new URLSearchParams({ productId, marketId });
      if (currency) params.set('currency', currency);
      const response = await fetch(`${api}?${params}`, { cache: 'no-store' });
      if (!response.ok) throw Error();
      const next: Snapshot = await response.json();
      setData(next);
      setRow(next.units?.find(r => r.unit === row?.unit) ?? next.units?.[0]);
      if (save) setMessage('市场价已保存');
    } catch {
      setMessage('无法确认最新价目，请重新加载核对。');
    } finally {
      setBusy(false);
    }
  }
  const selectClass =
    'mt-1 block h-10 w-full rounded-md border bg-background px-2';
  return (
    <fieldset
      disabled={busy}
      className="my-3 min-w-0 space-y-3 rounded-lg border p-3 text-sm"
    >
      <Button
        variant="outline"
        type="button"
        onClick={() => load(data?.marketId, data?.currency)}
      >
        {data ? '重新加载价目' : '市场定价'}
      </Button>
      {busy && !data && (
        <LoadingRegion className="space-y-3">
          <FormFields count={2} />
          <FormFields count={1} className="grid" />
          <FormFields count={2} />
        </LoadingRegion>
      )}
      {data &&
        (!data.markets.length ? (
          <p>请先在设置中启用有可用运费和币种的市场。</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              销售市场
              <select
                className={selectClass}
                value={data.marketId ?? ''}
                onChange={e => load(e.target.value)}
              >
                <option value="">请选择市场</option>
                {data.markets.map(m => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            {market && row && (
              <>
                <label>
                  交易币种
                  <select
                    className={selectClass}
                    value={data.currency}
                    onChange={e => load(market.id, e.target.value)}
                  >
                    {market.currencies.map(c => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label className="sm:col-span-2">
                  售卖单元
                  <select
                    className={selectClass}
                    value={row.unit}
                    onChange={e => {
                      setMessage('');
                      setRow(data.units?.find(r => r.unit === e.target.value));
                    }}
                  >
                    {data.units?.map(r => (
                      <option key={r.unit} value={r.unit}>
                        {r.unit.startsWith('product:') ? '商品' : '规格'} ·{' '}
                        {r.sku} · {r.original}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  指定售价
                  <Input
                    inputMode="decimal"
                    value={row.price}
                    onChange={e => setRow({ ...row, price: e.target.value })}
                  />
                </label>
                <label>
                  指定划线价
                  <Input
                    inputMode="decimal"
                    value={row.comparePrice}
                    onChange={e =>
                      setRow({ ...row, comparePrice: e.target.value })
                    }
                  />
                </label>
                <p className="text-muted-foreground sm:col-span-2">
                  两项留空则使用本单元原价或按有效汇率换算。商品价不会覆盖规格价。保存后立即生效。
                </p>
                <label>
                  <input
                    type="checkbox"
                    checked={row.enabled}
                    onChange={e =>
                      setRow({ ...row, enabled: e.target.checked })
                    }
                  />{' '}
                  允许销售
                </label>
                <div aria-live="polite">
                  当前生效价：
                  <strong>
                    {row.quote.sellable
                      ? `${row.quote.currency} ${row.quote.amount} · ${sources[row.quote.source]}`
                      : row.quote.reason === 'NOT_FOR_SALE'
                        ? '禁止销售'
                        : `不可报价 · ${row.quote.reason}`}
                  </strong>
                </div>
                <Button
                  type="button"
                  onClick={() => load(market.id, data.currency, true)}
                >
                  保存市场价
                </Button>
              </>
            )}
          </div>
        ))}
      <div role="status">{busy ? '正在读取价目…' : message}</div>
    </fieldset>
  );
}
