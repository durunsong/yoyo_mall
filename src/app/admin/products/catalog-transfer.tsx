'use client';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import type { TransferRow } from '@/lib/server/catalog-template';

type Outcome = {
  row: number;
  status: 'saved' | 'replayed' | 'error' | 'create' | 'update';
  error?: string;
  productId?: string;
};
export function CatalogTransfer({
  ids,
  reload,
}: {
  ids: string[];
  reload: () => void;
}) {
  const [raw, setRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<Outcome[]>([]);
  const change = (value: string) => {
    setRaw(value);
    setError('');
    setResults([]);
  };
  const labels = {
    create: '新增草稿',
    update: '更新商品',
    saved: '已保存',
    replayed: '已处理，未重复写入',
    error: '未写入',
  };
  async function run(action: 'export' | 'copy' | 'preview' | 'confirm') {
    setBusy(true);
    setError('');
    try {
      const exporting = action === 'export' || action === 'copy';
      const body = exporting
        ? { action: 'export', productIds: ids }
        : { action, file: JSON.parse(raw) };
      const res = await fetch('/api/products/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok)
        throw Error(
          res.status === 403
            ? '无权访问商品目录'
            : res.status === 400
              ? '请核对模板版本、批次及行数'
              : res.status === 413
                ? '文件过大，请分批导入'
                : '请求失败，请重试',
        );
      if (exporting) {
        const file: { rows: TransferRow[] } = await res.json();
        if (action === 'copy') {
          const row = file.rows[0];
          row.operation = 'create';
          delete row.revision;
          for (const v of [row, ...row.variants]) v.sku = '';
        }
        const content = JSON.stringify(file, null, 2);
        change(content);
        if (action === 'export') {
          const url = URL.createObjectURL(
            new Blob([content], { type: 'application/json' }),
          );
          const link = document.createElement('a');
          link.href = url;
          link.download = 'catalog-v1.json';
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
      } else {
        const { results } = await res.json();
        setResults(results);
        if (action === 'confirm') reload();
      }
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? 'JSON 格式错误，请核对引号和逗号'
          : e instanceof Error
            ? e.message
            : '请重试',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">导入与复制</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>商品目录 · JSON v1</DialogTitle>
          <DialogDescription>
            已选择 {ids.length} 件。每批最多 50 件、2 MB。复制时请填写全部新
            SKU，草稿库存从 0 开始。
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={busy || !ids.length || ids.length > 50}
            onClick={() => run('export')}
          >
            导出所选
          </Button>
          <Button
            variant="outline"
            disabled={busy || ids.length !== 1}
            onClick={() => run('copy')}
          >
            复制为草稿
          </Button>
        </div>
        <label className="text-sm font-medium">
          读取目录文件
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            className="block w-full py-2 text-sm"
            onChange={async e => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              change('');
              if (f.size > 2000000) return setError('文件过大，请分批导入');
              setBusy(true);
              try {
                change(await f.text());
              } catch {
                setError('无法读取文件');
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
        <label className="text-sm font-medium">
          目录内容
          <textarea
            spellCheck={false}
            className="bg-muted/30 mt-2 block h-52 w-full rounded-md border p-3 font-mono text-xs"
            value={raw}
            disabled={busy}
            onChange={e => change(e.target.value)}
          />
        </label>
        <p className="text-muted-foreground text-sm">
          可选文本与价格留空保留原值。更新须保留商品键、SKU 和版本；如提示
          revision，请重新导出。确认仅写入预检通过的行，重复提交会跳过成功行。
        </p>
        <div
          role="status"
          className="max-h-64 divide-y overflow-auto text-sm [overflow-wrap:anywhere]"
        >
          {error && <p className="text-destructive">{error}</p>}
          {results.map(r => (
            <p
              key={r.row}
              className="flex min-h-11 flex-wrap items-center justify-between gap-x-2 py-1"
            >
              <span className={r.error ? 'text-destructive' : ''}>
                第 {r.row} 行 · {labels[r.status]} {r.error}
              </span>
              {r.productId && (
                <a
                  className="hover:bg-muted inline-flex min-h-9 items-center gap-1 rounded-md px-2 font-medium"
                  href={'/admin/products?id=' + encodeURIComponent(r.productId)}
                >
                  查看商品
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </a>
              )}
            </p>
          ))}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            disabled={busy || !raw.trim()}
            variant="outline"
            onClick={() => run('preview')}
          >
            预检
          </Button>
          <Button
            disabled={
              busy ||
              !results.some(r => ['create', 'update'].includes(r.status))
            }
            onClick={() => run('confirm')}
          >
            确认导入
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
