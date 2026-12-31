'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { inventory } from '@/lib/server/translation-inventory';
type Rows = Awaited<ReturnType<typeof inventory>>['rows'];
type Edits = Record<string, { revision: string; text: string }>;
// Hold the revision from the first keystroke, never a revision received during editing.
export function InlineCandidates({
  rows,
  url,
  refresh,
  dirty,
  disabled,
}: {
  rows: Rows;
  url: string;
  refresh: () => void;
  dirty: (value: boolean) => void;
  disabled: boolean;
}) {
  const [edits, set] = useState<Edits>({});
  const [busy, saving] = useState(false);
  const [message, notify] = useState('');
  function update(next: Edits) {
    set(next);
    dirty(Object.keys(next).length > 0);
  }
  async function save(row: Rows[number]) {
    const edit = edits[row.key];
    if (!edit || busy) return;
    saving(true);
    notify('');
    const label = `${row.locale} · ${row.context ?? row.field}`;
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'draft', key: row.key, ...edit }),
      });
      if (!r.ok) {
        notify(
          `${label} · ${r.status === 409 ? '版本冲突，保留输入，请核对新候选' : '保存失败，请检查内容后重试'}`,
        );
        return;
      }
      const next = { ...edits };
      delete next[row.key];
      update(next);
      notify(`${label} · 候选已保存并保护`);
      refresh();
    } catch {
      notify(`${label} · 网络错误，改动已保留`);
    } finally {
      saving(false);
    }
  }
  return (
    <section aria-label="逐字段候选" className="space-y-3">
      <p className="text-sm">
        保存候选会锁定人工改稿，不会发布或撤下现有译文。
      </p>
      {rows.map(row => {
        const edit = edits[row.key];
        const label = `${row.context ?? row.field} · ${row.locale}`;
        return (
          <div
            key={row.key}
            className="grid min-w-0 grid-cols-1 gap-1 border-t pt-2 text-sm break-all"
          >
            <strong>
              {label} · {row.origin} · {row.review ?? row.status}
              {row.locked ? ' · 已保护' : ''}
            </strong>
            <p>原文：{row.original}</p>
            <p>已发布：{row.published ? row.text : '—'}</p>
            <Textarea
              aria-label={`候选 · ${row.locale} · ${row.context ?? row.field}`}
              disabled={busy || disabled}
              value={edit?.text ?? row.candidate ?? ''}
              onChange={e =>
                update({
                  ...edits,
                  [row.key]: {
                    text: e.target.value,
                    revision: edit?.revision ?? row.revision,
                  },
                })
              }
            />
            {edit && edit.revision !== row.revision && (
              <p role="alert">服务器已有新修订，未覆盖输入：{row.candidate}</p>
            )}
            <Button
              className="h-auto min-h-10 max-w-full min-w-0 justify-self-start break-all whitespace-normal"
              type="button"
              variant="outline"
              disabled={busy || disabled || !edit?.text.trim()}
              onClick={() => save(row)}
            >
              保存并锁定 · {row.context ?? row.field}
            </Button>
          </div>
        );
      })}
      {!!Object.keys(edits).length && (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => {
            update({});
            notify('');
          }}
        >
          放弃候选改动
        </Button>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
