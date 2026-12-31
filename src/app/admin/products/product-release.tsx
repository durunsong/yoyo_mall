'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { previewProduct } from '@/lib/server/product-release';

type Preview = Awaited<ReturnType<typeof previewProduct>>;
const labels = {
  approve: '待确认',
  live: '已发布',
  original: '保留编码',
  fallback: '回退显示',
  blocked: '缺失或过期',
};
export function ProductRelease({
  id,
  dirty,
  onPublished,
}: {
  id: string;
  dirty: boolean;
  onPublished: () => void;
}) {
  const [data, setData] = useState<Preview>();
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function request(publish = false) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(
        '/api/admin/translations/product-release?id=' + encodeURIComponent(id),
        publish && data
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                revision: data.revision,
                groups: data.groups
                  .filter(g => chosen.includes(g.locale))
                  .map(({ locale, revision }) => ({ locale, revision })),
              }),
            }
          : { cache: 'no-store' },
      );
      const result = await response.json();
      if (!response.ok) {
        setError(
          result.error === 'SOURCE_CONFLICT'
            ? '来源语存在不同的已发布译文，请先在翻译中心核对或撤回，再重新预览。'
            : `无法发布（${result.error}），请检查在售条件、必填译文和最新修订后重新预览。`,
        );
        setData(undefined);
        return;
      }
      if (publish) {
        toast.success(
          result.pending ? '发布成功，缓存刷新待补偿' : '已发布所选版本',
        );
        onPublished();
      } else {
        setData(result);
        setChosen([]);
      }
    } catch {
      setError('请求中断，请刷新预览核对发布结果。');
      setData(undefined);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="my-3 min-w-0 space-y-2 rounded-lg border p-3 text-sm break-words"
      aria-label="多语言发布"
      aria-busy={busy}
    >
      <Button
        type="button"
        variant="outline"
        disabled={dirty || busy}
        onClick={() => request()}
      >
        预览已保存版本
      </Button>
      {dirty && <p>请先保存译文。</p>}
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <p>
            仅发布已保存的原文和勾选的译文。未保存的表单修改不会提交，未勾选的语言沿用线上版本或回退。
          </p>
          <strong>
            {data.source} · {data.name}
          </strong>
          <p>{data.shortDesc}</p>
          <p>{data.description}</p>
          {data.groups.map(g => (
            <div key={g.locale} className="border-t pt-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={!g.ready || busy}
                  checked={chosen.includes(g.locale)}
                  onChange={e =>
                    setChosen(
                      e.target.checked
                        ? [...chosen, g.locale]
                        : chosen.filter(c => c !== g.locale),
                    )
                  }
                />
                {g.locale} · {g.ready ? '就绪' : '未就绪'}
              </label>
              <details>
                <summary className="cursor-pointer">
                  核对字段（{g.fields.length}）
                </summary>
                {g.fields.map((f, i) => (
                  <p key={i}>
                    {f.label} · {f.original} → {f.value}（{labels[f.action]}）
                  </p>
                ))}
              </details>
            </div>
          ))}
          <Button
            type="button"
            disabled={busy || dirty}
            onClick={() => request(true)}
          >
            确认保存并发布 · {data.source} + {chosen.length}
          </Button>
        </>
      )}
    </section>
  );
}
