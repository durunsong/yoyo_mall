'use client';
import { AdminEmptyState } from '@/components/admin/empty-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SUPPORTED_CURRENCIES } from '@/lib/payments/stripe-transition';
type Attribute = { name: string; value: string };
type Item = {
  id?: string;
  name: string;
  sku: string;
  price: string;
  isActive: boolean;
  attributes: Attribute[];
};
type Stock = {
  quantity: number;
  reservedQuantity: number;
  lowStockThreshold: number;
};
export type EditorData = {
  brand: string | null;
  saleFrom: string | null;
  saleUntil: string | null;
  saleCountries: string[];
  variants: (Item & { inventory: Stock | null; imageId: string | null })[];
  reviews: {
    id: string;
    rating: number;
    isPublished: boolean;
    content: string | null;
    title: string | null;
  }[];
};
type Source = {
  editor: EditorData;
  currency: string;
  images: { id: string; url: string }[];
  weight?: string;
  metaTitle?: string;
  metaDesc?: string;
};
type Row = Item & {
  quantity: string;
  previousQuantity?: number | null;
  lowStockThreshold: string;
  reserved: number;
  image: string | null;
};
function local(iso?: string | null) {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 19);
}
export function openDraft(p?: Source) {
  const data = p?.editor;
  const variants: Row[] =
    data?.variants.map(
      ({ id, name, sku, price, attributes, isActive, imageId, inventory }) => ({
        id,
        name,
        sku,
        price,
        attributes,
        isActive,
        image: p?.images.find(i => i.id === imageId)?.url ?? null,
        quantity: String(inventory?.quantity ?? 0),
        previousQuantity: inventory?.quantity ?? null,
        reserved: inventory?.reservedQuantity ?? 0,
        lowStockThreshold: String(inventory?.lowStockThreshold ?? 10),
      }),
    ) ?? [];
  return {
    variants,
    brand: data?.brand ?? '',
    currency: p?.currency ?? 'USD',
    saleFrom: local(data?.saleFrom),
    saleUntil: local(data?.saleUntil),
    countries: data?.saleCountries.join(', ') ?? '',
    weight: p?.weight ?? '',
    metaTitle: p?.metaTitle ?? '',
    metaDesc: p?.metaDesc ?? '',
  };
}
type Draft = ReturnType<typeof openDraft>;
export function draftFields({
  variants,
  countries,
  brand,
  currency,
  saleFrom,
  saleUntil,
  weight,
  metaTitle,
  metaDesc,
}: Draft) {
  const toUTC = (s: string) => (s ? new Date(s).toISOString() : null);
  const qty = (s: string) => (/^\d+$/.test(s) ? Number(s) : null);
  return {
    currency,
    weight: weight ? Number(weight) : null,
    metaTitle,
    metaDesc,
    operations: {
      brand,
      saleFrom: toUTC(saleFrom),
      saleUntil: toUTC(saleUntil),
      saleCountries: countries.trim()
        ? countries
            .trim()
            .toUpperCase()
            .split(/[，,\s]+/)
        : [],
      variants: variants.map(v => ({
        id: v.id,
        sku: v.sku,
        name: v.name,
        price: Number(v.price),
        image: v.image,
        quantity: qty(v.quantity),
        previousQuantity: v.previousQuantity,
        lowStockThreshold: qty(v.lowStockThreshold),
        attributes: v.attributes,
        isActive: v.isActive,
      })),
    },
  };
}
export function SkuEditor({
  draft,
  change,
  images,
  source,
}: {
  draft: Draft;
  change: (d: Draft) => void;
  images: string[];
  source?: Source;
}) {
  const patch = (p: Partial<Draft>) => change({ ...draft, ...p });
  const rows = draft.variants;
  const section = 'space-y-3 border-t pt-4';
  const grid = 'grid gap-3 sm:grid-cols-2';
  return (
    <div className="space-y-6 text-sm">
      <section className={section}>
        <h3 className="font-semibold">规格与库存</h3>
        <p>
          有规格时按规格独立扣减，商品总库存不参与销售。保存后只能停用已有规格，保留历史订单。
        </p>
        {rows.map((v, i) => {
          const update = (value: Partial<Row>) =>
            patch({
              variants: rows.map((r, j) => (j === i ? { ...r, ...value } : r)),
            });
          return (
            <fieldset
              key={v.id ?? i}
              className="space-y-3 rounded-lg border p-4"
            >
              <legend>规格 {i + 1}</legend>
              <div className={grid}>
                <label>
                  规格名称
                  <Input
                    value={v.name}
                    onChange={e => update({ name: e.target.value })}
                  />
                </label>
                <label>
                  规格 SKU
                  <Input
                    value={v.sku}
                    onChange={e => update({ sku: e.target.value })}
                  />
                </label>
                <label>
                  规格价格 ({draft.currency})
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={v.price}
                    onChange={e => update({ price: e.target.value })}
                  />
                </label>
                <label>
                  规格图片
                  <select
                    className="block w-full rounded-md border p-2"
                    value={v.image ?? ''}
                    onChange={e => update({ image: e.target.value || null })}
                  >
                    <option value="">默认首图</option>
                    {images.map((url, n) => (
                      <option key={n} value={url}>
                        图片 {n + 1} · {url.split('/').pop()}
                      </option>
                    ))}
                    {v.image && !images.includes(v.image) && (
                      <option value={v.image}>图片已移除，请重新选择</option>
                    )}
                  </select>
                </label>
                <label>
                  库存总量
                  <Input
                    type="number"
                    min={v.reserved}
                    value={v.quantity}
                    onChange={e => update({ quantity: e.target.value })}
                  />
                </label>
                <label>
                  预警阈值
                  <Input
                    type="number"
                    min={0}
                    value={v.lowStockThreshold}
                    onChange={e =>
                      update({ lowStockThreshold: e.target.value })
                    }
                  />
                </label>
              </div>
              <p>
                已预留 {v.reserved} · 可售{' '}
                {Math.max(0, Number(v.quantity) - v.reserved)}
              </p>
              {v.attributes.map((attr, j) => (
                <div key={j} className="flex items-end gap-2">
                  {(['name', 'value'] as const).map(k => (
                    <label key={k}>
                      {k === 'name' ? '属性名' : '属性值'}
                      <Input
                        value={attr[k]}
                        onChange={e =>
                          update({
                            attributes: v.attributes.map((a, n) =>
                              n === j ? { ...a, [k]: e.target.value } : a,
                            ),
                          })
                        }
                      />
                    </label>
                  ))}
                  <Button
                    variant="outline"
                    onClick={() =>
                      update({
                        attributes: v.attributes.filter((_, n) => n !== j),
                      })
                    }
                  >
                    移除属性
                  </Button>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-4">
                <Button
                  variant="outline"
                  onClick={() =>
                    update({
                      attributes: [...v.attributes, { name: '', value: '' }],
                    })
                  }
                >
                  添加属性
                </Button>
                <label>
                  <input
                    type="checkbox"
                    checked={v.isActive}
                    onChange={e => update({ isActive: e.target.checked })}
                  />{' '}
                  启用规格
                </label>
                {!v.id && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      patch({ variants: rows.filter((_, n) => n !== i) })
                    }
                  >
                    移除此规格
                  </Button>
                )}
              </div>
            </fieldset>
          );
        })}
        <Button
          variant="outline"
          onClick={() =>
            patch({
              variants: [
                ...rows,
                {
                  name: '',
                  sku: '',
                  price: '',
                  quantity: '0',
                  reserved: 0,
                  lowStockThreshold: '10',
                  image: null,
                  isActive: true,
                  attributes: [],
                },
              ],
            })
          }
        >
          添加规格
        </Button>
      </section>
      <section className={section}>
        <h3 className="font-semibold">销售范围与上下架</h3>
        <div className={grid}>
          <label>
            基础币种
            <select
              disabled={!!source}
              value={draft.currency}
              className="block w-full rounded-md border p-2"
              onChange={e => patch({ currency: e.target.value })}
            >
              {Array.from(
                new Set([...Object.keys(SUPPORTED_CURRENCIES), draft.currency]),
              ).map(c => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            可售市场（留空不限）
            <Input
              value={draft.countries}
              placeholder="US, GB"
              onChange={e => patch({ countries: e.target.value })}
            />
          </label>
          <label>
            上架时间（本地）
            <Input
              type="datetime-local"
              step="1"
              value={draft.saleFrom}
              onChange={e => patch({ saleFrom: e.target.value })}
            />
          </label>
          <label>
            下架时间（本地）
            <Input
              type="datetime-local"
              step="1"
              value={draft.saleUntil}
              onChange={e => patch({ saleUntil: e.target.value })}
            />
          </label>
        </div>
        <p>
          仅已发布商品按时展示，指定市场后需顾客确认市场。保存后可独立维护翻译与各市场
          SKU 价格和开关。
        </p>
      </section>
      <section className={section}>
        <h3 className="font-semibold">品牌与物流</h3>
        <div className={grid}>
          <label>
            品牌
            <Input
              value={draft.brand}
              onChange={e => patch({ brand: e.target.value })}
            />
          </label>
          <label>
            重量 (kg)
            <Input
              type="number"
              step="0.01"
              min="0"
              value={draft.weight}
              onChange={e => patch({ weight: e.target.value })}
            />
          </label>
        </div>
      </section>
      <section className={section}>
        <h3 className="font-semibold">SEO</h3>
        <label>
          页面标题
          <Input
            value={draft.metaTitle}
            onChange={e => patch({ metaTitle: e.target.value })}
          />
        </label>
        <label>
          页面描述
          <Input
            value={draft.metaDesc}
            onChange={e => patch({ metaDesc: e.target.value })}
          />
        </label>
      </section>
      {source && (
        <details className={section}>
          <summary>最近评价（最多 10 条）</summary>
          {source.editor.reviews.length ? (
            source.editor.reviews.map(r => (
              <div
                key={r.id}
                className="space-y-1 border-t pt-3 text-sm [overflow-wrap:anywhere]"
              >
                <p className="text-muted-foreground text-xs">
                  {r.isPublished ? '已公开' : '未公开'} · {r.rating}/5
                </p>
                {r.title && <p className="font-medium">{r.title}</p>}
                {r.content && (
                  <p className="whitespace-pre-wrap">{r.content}</p>
                )}
              </div>
            ))
          ) : (
            <AdminEmptyState
              compact
              title="暂无评价"
              description="顾客提交商品评价后，可在这里查看。"
            />
          )}
        </details>
      )}
    </div>
  );
}
