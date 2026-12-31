'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/hooks/use-i18n';

type Rule = {
  id: number;
  revision: number;
  term: string;
  target: string;
  enabled: boolean;
};
type List = { rules: Rule[]; memories: number; enabled: boolean };
export function Terms({ locale }: { locale: string }) {
  const zh = useI18n().locale === 'zh-CN';
  const [data, setData] = useState<List>();
  const [editing, setEditing] = useState<Rule>();
  const [term, setTerm] = useState(''),
    [target, setTarget] = useState('');
  const [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  function select(rule?: Rule) {
    setEditing(rule);
    setTerm(rule?.term ?? '');
    setTarget(rule?.target ?? '');
  }
  async function load(
    change?: { term: string; target: string; enabled: boolean },
    previous?: Rule,
  ) {
    setBusy(true);
    setMessage('');
    try {
      const r = await fetch(
        '/api/admin/translations/terms?locale=' + locale,
        change
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                ...change,
                previous: previous && {
                  id: previous.id,
                  revision: previous.revision,
                },
              }),
            }
          : { cache: 'no-store' },
      );
      if (!r.ok) throw Error();
      setData(await r.json());
      if (change) {
        select();
        setMessage(
          zh
            ? '已保存。请重新预检，线上译文未更改。'
            : 'Saved. Recheck before reuse. Published text is unchanged.',
        );
      }
    } catch {
      setMessage(
        zh
          ? '检查重复词条、内容或版本后重新加载。'
          : 'Check duplicates, input and revision, then reload.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="rounded-lg border p-3 text-sm"
      onToggle={e => {
        if (e.currentTarget.open && !data && !busy) void load();
      }}
    >
      <summary className="cursor-pointer font-semibold">
        {zh ? '术语与记忆' : 'Terms and memory'} · {locale}
      </summary>
      {data && (
        <div className="space-y-3 pt-3">
          <p>
            {zh ? '已审记忆历史' : 'Reviewed history'}: {data.memories} ·{' '}
            {!data.enabled
              ? zh
                ? '已停用'
                : 'Disabled'
              : zh
                ? '仅复用已指定来源语言的同语境译文。指定译法留空即保留原词。'
                : 'Exact matches require a source locale. Leave the target blank to keep the original.'}
          </p>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={e => {
              e.preventDefault();
              void load({ term, target, enabled: true }, editing);
            }}
          >
            <label>
              {zh ? '原词' : 'Term'}
              <input
                required
                maxLength={100}
                className="block w-full rounded border p-2"
                value={term}
                onChange={e => setTerm(e.target.value)}
              />
            </label>
            <label>
              {zh ? '指定译法' : 'Target wording'}
              <input
                maxLength={100}
                className="block w-full rounded border p-2"
                value={target}
                onChange={e => setTarget(e.target.value)}
              />
            </label>
            <Button type="submit" disabled={busy}>
              {zh ? '保存术语' : 'Save term'}
            </Button>
            {editing && (
              <Button type="button" variant="outline" onClick={() => select()}>
                {zh ? '取消' : 'Cancel'}
              </Button>
            )}
          </form>
          {data.rules.map(r => (
            <div key={r.id} className="flex flex-wrap items-center gap-2">
              <span className="break-all">
                #{r.id} · {r.term} → {r.target || r.term} · v{r.revision}
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => select(r)}
              >
                {zh ? '修改术语' : 'Edit term'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  load(
                    { term: r.term, target: r.target, enabled: !r.enabled },
                    r,
                  )
                }
              >
                {r.enabled
                  ? zh
                    ? '停用术语'
                    : 'Disable term'
                  : zh
                    ? '启用术语'
                    : 'Enable term'}
              </Button>
            </div>
          ))}
        </div>
      )}
      <p role="status">{message}</p>
      <Button
        type="button"
        variant="ghost"
        disabled={busy}
        onClick={() => load()}
      >
        {zh ? '刷新词表' : 'Reload terms'}
      </Button>
    </details>
  );
}
