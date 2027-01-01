'use client';
import { usePageRead } from '@/components/admin/page-refresh';
import {
  FieldSkeleton,
  SettingsSectionSkeleton,
} from '@/components/admin/admin-skeleton';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import {
  QuoteBreakdown,
  type Totals,
} from '@/components/cart/delivery-estimate';
const fields = {
  code: '线路代码',
  name: '线路名称',
  carrierCodes: '承运代码（逗号分隔）',
  deliveryMinDays: '最少天数',
  deliveryMaxDays: '最多天数',
  maxWeight: '限重 kg（空为不限）',
  baseFee: '基础费',
  perKgFee: '每 kg 费用',
  fuelSurcharge: '燃油费',
  freeShippingThreshold: '免邮门槛（空为不启用）',
};
type Lane = Record<keyof typeof fields, string | null> & {
  id: string;
  enabled: boolean;
  laneRevision: number;
  feeCurrency: string | null;
  restrictedCategories: string[];
  postalRequired: boolean;
};
type Market = {
  id: string;
  country: string;
  currencies: string[];
  lanes: Lane[];
};
type Unit = { id: string; sku: string };
type Directory = {
  markets: Market[];
  categories: { id: string; name: string }[];
  products: (Unit & { variants: Unit[] })[];
};
const api = '/api/admin/shipping-lanes';
const style = 'block w-full rounded-md border bg-background p-2';
export function ShippingLanes() {
  const [data, set] = useState<Directory>();
  const [marketId, choose] = useState('');
  const [id, select] = useState('');
  const [version, refresh] = useState(0);
  const [notice, say] = useState('');
  const [result, show] = useState<Totals>();
  const [busy, wait] = useState(false);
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
        say(current => current === '读取失败，请刷新' ? '' : current);
        set(d);
      })
      .catch(() => {
        if (!ac.signal.aborted) say('读取失败，请刷新');
      });
    track(read);
    return () => ac.abort();
  }, [version, track]);
  const market = data?.markets.find(m => m.id === marketId) ?? data?.markets[0];
  const lane = market?.lanes.find(l => l.id === id);
  async function submit(form: FormData, preview: boolean) {
    if (!market || busy) return;
    wait(true);
    say('');
    show(undefined);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    const [productId, variantId] = field('unit').split(':');
    const currency = field('feeCurrency');
    const body = preview
      ? {
          country: market.country,
          currency,
          postalCode: field('postalCode'),
          couponCode: field('couponCode') || undefined,
          items: [
            { productId, variantId, quantity: Number(field('quantity')) },
          ],
        }
      : {
          ...Object.fromEntries(
            Object.keys(fields).map(k => [k, field(k) || null]),
          ),
          id: lane?.id,
          marketId: market.id,
          laneRevision: lane?.laneRevision ?? 0,
          feeCurrency: currency,
          carrierCodes: field('carrierCodes').split(/[,，]/),
          deliveryMinDays: Number(field('deliveryMinDays')),
          deliveryMaxDays: Number(field('deliveryMaxDays')),
          enabled: form.has('enabled'),
          postalRequired: form.has('postalRequired'),
          restrictedCategories: form.getAll('restrictedCategories'),
        };
    try {
      const r = await fetch(preview ? '/api/orders/estimate' : api, {
        method: preview ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const answer = await r.json();
      if (!r.ok) return say(answer.reason ?? answer.error);
      if (preview) show(answer.estimate);
      else {
        select(answer.id);
        refresh(v => v + 1);
        say('已保存，配送说明需重新审批。');
      }
    } catch {
      say('请求失败，请刷新核对。');
    } finally {
      wait(false);
    }
  }
  if (!data && !notice)
    return (
      <SettingsSectionSkeleton>
        <div className="grid max-w-5xl gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map(i => <FieldSkeleton key={i} />)}
          {Object.keys(fields).map(key => <FieldSkeleton key={key} />)}
          <div className="space-y-1">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-24" />
          </div>
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-10" />
          <div className="col-start-1"><FieldSkeleton /></div>
          {[0, 1, 2].map(i => <FieldSkeleton key={i} />)}
          <Skeleton className="h-10" />
        </div>
      </SettingsSectionSkeleton>
    );
  return (
    <section aria-label="国际配送" className="space-y-3 border-t pt-5">
      <h3 className="font-semibold">国际配送</h3>
      <p className="text-muted-foreground text-sm">
        按基础费从低到高匹配可用线路。试算只使用已保存配置，保存后请重新审批双语配送说明。
      </p>
      <form
        key={`${market?.id}:${id}:${version}:${lane?.laneRevision}`}
        onChange={() => {
          show(undefined);
          say('');
        }}
        onSubmit={e => {
          e.preventDefault();
          void submit(
            new FormData(e.currentTarget),
            (e.nativeEvent as SubmitEvent).submitter?.id === 'simulate-lane',
          );
        }}
      >
        <fieldset
          disabled={busy || !market}
          className="grid min-w-0 max-w-5xl gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          <label>
            目的市场
            <select
              className={style}
              value={market?.id ?? ''}
              onChange={e => {
                choose(e.target.value);
                select('');
              }}
            >
              {data?.markets.map(m => (
                <option key={m.id} value={m.id}>
                  {m.country}
                </option>
              ))}
            </select>
          </label>
          <label>
            配送线路
            <select
              className={style}
              value={id}
              onChange={e => select(e.target.value)}
            >
              <option value="">新建线路</option>
              {market?.lanes.map(l => (
                <option key={l.id} value={l.id}>
                  {l.code} · {l.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            运费币种
            <select
              className={style}
              name="feeCurrency"
              defaultValue={lane?.feeCurrency ?? market?.currencies[0]}
            >
              {market?.currencies.map(c => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          {(Object.keys(fields) as (keyof typeof fields)[]).map(k => (
            <label key={k}>
              {fields[k]}
              <Input
                name={k}
                defaultValue={String(lane?.[k] ?? '')}
                readOnly={k === 'code' && !!lane}
              />
            </label>
          ))}
          <label>
            禁运品类
            <select
              multiple
              className={style}
              name="restrictedCategories"
              defaultValue={lane?.restrictedCategories ?? []}
            >
              {data?.categories.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              name="postalRequired"
              defaultChecked={lane?.postalRequired}
            />{' '}
            必填邮编
          </label>
          <label>
            <input
              type="checkbox"
              name="enabled"
              defaultChecked={lane?.enabled ?? true}
            />{' '}
            启用线路
          </label>
          <Button type="submit">保存线路</Button>
          <label className="col-start-1">
            试算 SKU
            <select name="unit" className={style}>
              {data?.products.flatMap(p =>
                p.variants.length ? (
                  p.variants.map(v => (
                    <option key={v.id} value={`${p.id}:${v.id}`}>
                      {v.sku}
                    </option>
                  ))
                ) : (
                  <option key={p.id} value={p.id}>
                    {p.sku}
                  </option>
                ),
              )}
            </select>
          </label>
          <label>
            数量
            <Input name="quantity" type="number" defaultValue="1" />
          </label>
          <label>
            邮编
            <Input name="postalCode" />
          </label>
          <label>
            试算优惠码
            <Input name="couponCode" />
          </label>
          <Button id="simulate-lane" variant="outline" type="submit">
            试算已发布运费
          </Button>
        </fieldset>
      </form>
      <div role="status">
        {notice}
        {result && (
          <>
            <p>{result.delivery}</p>
            <QuoteBreakdown totals={result} />
          </>
        )}
      </div>
    </section>
  );
}
