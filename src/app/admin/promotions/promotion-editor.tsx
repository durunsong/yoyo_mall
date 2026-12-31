'use client';
import { MerchTranslations } from '../translations/resource-translations';
import { useState, type FormEvent } from 'react';
import type { Campaign } from '@/lib/promotion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
const locales = ['zh-CN', 'en-US'] as const;
export function PromotionEditor({
  ids,
  records,
  options,
  products,
}: {
  ids: Record<string, string>;
  records: Campaign[];
  options: { key: string; label: string }[];
  products: { id: string; sku: string; name: string }[];
}) {
  const [current, select] = useState<Campaign>(),
    [message, say] = useState(''),
    [busy, setBusy] = useState(false);
  const code = current?.code ?? '';
  const latest = records.find(c => c.code === code);
  const changed = current && current.updatedAt !== latest?.updatedAt;
  const key = current ? `${current.marketId}:${current.currency}` : '';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || changed) return;
    const preview =
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ===
      'preview';
    const fields = new FormData(event.currentTarget);
    const read = (name: string) => String(fields.get(name) ?? '');
    const [marketId, currency] = read('market').split(':');
    const body = {
      marketId,
      currency,
      code: read('code'),
      type: read('type'),
      value: Number(read('value')),
      minimumAmount: Number(read('minimumAmount')),
      usageLimit: Number(read('usageLimit')),
      isActive: fields.has('active'),
      startsAt: new Date(read('startsAt') + 'Z').toISOString(),
      expiresAt: new Date(read('expiresAt') + 'Z').toISOString(),
      updatedAt: current?.updatedAt ?? null,
      promotion: {
        products: fields.getAll('products'),
        ...Object.fromEntries(
          locales.map(l => [
            l,
            {
              title: read(l + 'title'),
              description: read(l + 'description'),
              tag: read(l + 'tag'),
            },
          ]),
        ),
      },
    };
    setBusy(true);
    say('');
    try {
      const r = await fetch('/api/admin/promotions', {
        method: preview ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await r.json();
      if (!r.ok) {
        say(result.error);
        return;
      }
      if (preview)
        say(
          `只读预览：目标商品 ${result.subtotal} ${currency}，优惠 ${result.discountAmount}，剩余 ${result.remaining} 个名额。运费按 0 试算，结算时复核。`,
        );
      else location.reload();
    } catch {
      say('请求失败，请刷新核对保存结果。');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">营销中心</h1>
      <p>
        仅指定商品计入门槛和折扣。每单一券，结束时刻起失效。保存不会改变历史订单。
      </p>
      <label className="flex flex-wrap items-center gap-2">
        选择活动
        <select
          disabled={busy}
          className="max-w-full rounded border p-2"
          value={code}
          onChange={e => {
            select(records.find(c => c.code === e.target.value));
            say('');
          }}
        >
          <option value="">新建活动</option>
          {records.map(r => (
            <option key={r.code} value={r.code}>
              {r.code} · {r.promotion['zh-CN'].title} ·{' '}
              {r.isActive ? '启用' : '已关闭'}
            </option>
          ))}
        </select>
      </label>
      {changed && (
        <p role="alert">
          活动已变化，请核对后再保存。
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              select(latest);
              say('');
            }}
          >
            载入最新版
          </Button>
        </p>
      )}
      <form
        key={`${code}:${current?.updatedAt}`}
        className="space-y-5"
        onSubmit={submit}
        onChange={() => say('')}
      >
        <fieldset
          disabled={busy || changed}
          className="grid max-w-4xl min-w-0 gap-4 sm:grid-cols-2 [&_select]:block [&_select]:w-full [&_select]:rounded [&_select]:border [&_select]:p-2"
        >
          <label>
            券码
            <Input
              name="code"
              required
              readOnly={!!current}
              defaultValue={code}
              minLength={3}
              maxLength={40}
            />
          </label>
          <label>
            市场与币种
            <select name="market" required defaultValue={key}>
              <option value="">选择市场</option>
              {key && !options.some(o => o.key === key) && (
                <option value={key}>原币种不可用</option>
              )}
              {options.map(o => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            优惠类型
            <select name="type" defaultValue={current?.type}>
              <option value="FIXED_AMOUNT">固定金额</option>
              <option value="PERCENTAGE">百分比</option>
              <option value="FREE_SHIPPING">免运费</option>
            </select>
          </label>
          <label>
            优惠值（免运费填 0）
            <Input
              type="number"
              name="value"
              min="0"
              step="0.01"
              required
              defaultValue={current?.value}
            />
          </label>
          <label>
            指定商品满额
            <Input
              type="number"
              name="minimumAmount"
              min="0"
              step="0.01"
              required
              defaultValue={current?.minimumAmount ?? 0}
            />
          </label>
          <label>
            名额
            <Input
              type="number"
              name="usageLimit"
              min="1"
              required
              defaultValue={current?.usageLimit ?? 1}
            />
          </label>
          {(['startsAt', 'expiresAt'] as const).map(k => (
            <label key={k}>
              {k === 'startsAt' ? '开始' : '结束'}（UTC）
              <Input
                type="datetime-local"
                name={k}
                required
                step="1"
                defaultValue={current?.[k].slice(0, 19)}
              />
            </label>
          ))}
          <label className="sm:col-span-2">
            适用商品（可多选）
            <select
              multiple
              name="products"
              required
              defaultValue={current?.promotion.products}
            >
              {products.map(p => (
                <option key={p.id} value={p.id}>
                  {p.sku} · {p.name}
                </option>
              ))}
              {current?.promotion.products
                .filter(id => !products.some(p => p.id === id))
                .map(id => (
                  <option key={id} value={id}>
                    已删除 · {id}
                  </option>
                ))}
            </select>
          </label>
          {locales.map(l => (
            <fieldset key={l} className="space-y-2">
              <legend className="font-medium">{l}</legend>
              {(['title', 'description', 'tag'] as const).map((field, i) => (
                <label className="block" key={field}>
                  {['标题', '说明', '标签'][i]}
                  <Input
                    name={l + field}
                    required
                    defaultValue={current?.promotion[l][field]}
                  />
                </label>
              ))}
            </fieldset>
          ))}
          <label>
            <input
              name="active"
              type="checkbox"
              defaultChecked={current?.isActive ?? true}
            />{' '}
            启用活动
          </label>
        </fieldset>
        <div className="flex gap-3">
          <Button
            type="submit"
            value="preview"
            variant="outline"
            disabled={busy || changed}
          >
            预览资格
          </Button>
          <Button type="submit" disabled={busy || changed}>
            保存活动
          </Button>
        </div>
        <p role="status">{message}</p>
      </form>
      {current && (
        <MerchTranslations
          key={current.code}
          group="活动"
          root={ids[current.code]}
        />
      )}
    </section>
  );
}
