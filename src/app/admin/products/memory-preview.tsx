'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
const reasons: Record<string, string> = {
  LOCKED: '已保护',
  SKIP: '已有译文或不可生成',
  MISS: '未命中，请重新准备',
  NO_POLICY: '未设置来源语言或记忆已停用',
  INVALID: '记忆失效，请重新准备',
  PENDING: '已生成待审候选',
  REVIEWED: '命中已审译文',
  FORMAT: '保护片段异常',
};
type Check = {
  resource: string;
  field: string;
  original: string;
  reason: string;
  token?: string;
  decision?: number;
  text?: string;
};
export function MemoryPreview({
  query,
  disabled,
  refresh,
}: {
  query: string;
  disabled: boolean;
  refresh: () => void;
}) {
  const [rows, setRows] = useState<Check[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  async function check(token?: string) {
    setBusy(true);
    setError(false);
    try {
      const r = await fetch(
        '/api/admin/translations/memory?' + query,
        token
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token }),
            }
          : { cache: 'no-store' },
      );
      if (!r.ok) throw Error();
      setRows(await r.json());
      if (token) refresh();
    } catch {
      setError(true);
      setRows([]);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-2 text-sm">
      <Button
        type="button"
        variant="outline"
        disabled={disabled || busy}
        onClick={() => check()}
      >
        预检术语与记忆
      </Button>
      {error && <p role="alert">版本变化或预检失败，请重新预检。</p>}
      <ul aria-live="polite">
        {rows.map(r => (
          <li className="break-words" key={r.resource + '/' + r.field}>
            {r.field} · {r.original.slice(0, 50)} ·{' '}
            {reasons[r.reason] ?? r.reason.replace('CONFLICT:', '术语冲突 #')}
            {r.token && (
              <Button
                type="button"
                variant="outline"
                disabled={disabled || busy}
                onClick={() => check(r.token)}
              >
                复用 #{r.decision} · {r.text?.slice(0, 45)}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
