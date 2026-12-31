'use client';
import { MemoryPreview } from './memory-preview';
import { AdminFormSkeleton } from '@/components/admin/admin-skeleton';
import { DraftActions } from '../translations/draft-actions';
import { useInventory } from '../translations/workbench';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { Locale } from '@/lib/i18n/locale';

function SavedDrafts({
  locale,
  resource,
  disabled,
}: {
  locale: Locale;
  resource: string;
  disabled: boolean;
}) {
  const productId = resource.startsWith('product:')
    ? resource.split(':')[1]
    : undefined;
  const { result, reload } = useInventory(
    locale,
    undefined,
    productId
      ? '&scope=preparation&kind=product&id=' + encodeURIComponent(productId)
      : '',
  );
  return (
    <>
      <MemoryPreview
        query={new URLSearchParams({
          locale,
          kind: resource.split(':')[0],
          id: resource.split(':')[1],
        }).toString()}
        disabled={disabled}
        refresh={reload}
      />
      <DraftActions
        locale={locale}
        productId={productId}
        rows={
          result?.rows.filter(r => productId || r.resource === resource) ?? []
        }
        refresh={reload}
        disabled={disabled || !result}
      />
    </>
  );
}

type Field = {
  resource: string;
  field: string;
  label: string;
  original: string;
  context: string;
  text: string;
  published: boolean;
  source: boolean;
  stale: boolean;
  locked: boolean;
  fallback: string | null;
};
type Snapshot = {
  languages: { code: string; displayName?: string }[];
  revision: string;
  fields: Field[];
};
export function CatalogEditor({
  kind,
  id,
}: {
  kind: 'product' | 'category';
  id: string;
}) {
  const [locale, setLocale] = useState<Locale>('en-US');
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [changes, setChanges] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const url = (lang: Locale) =>
    '/api/admin/catalog-translations?' +
    new URLSearchParams({ kind, id, locale: lang });
  const dirty = Object.keys(changes).length > 0;
  async function request(lang: Locale, published?: boolean) {
    setBusy(true);
    setMessage('');
    try {
      if (snapshot && published !== undefined) {
        const edits = Object.entries(changes).map(([index, text]) => {
          const { resource, field } = snapshot.fields[Number(index)];
          return { resource, field, text };
        });
        const result = await fetch(url(lang), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            revision: snapshot.revision,
            published,
            changes: edits,
          }),
        });
        if (!result.ok) throw Error((await result.json()).error);
        setChanges({});
      }
      const result = await fetch(url(lang), { cache: 'no-store' });
      const data = await result.json();
      if (!result.ok) throw Error(data.error);
      setSnapshot(data);
      setLocale(lang);
      if (published !== undefined)
        setMessage(published ? '译文已发布' : '草稿已保存');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '译文加载失败');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="space-y-3 rounded-lg border p-3"
      aria-label="多语言内容"
    >
      {busy && !snapshot && <AdminFormSkeleton />}
      {!snapshot ? (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => request(locale)}
        >
          编辑译文
        </Button>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <strong>多语言内容</strong>
            <select
              aria-label="译文语言"
              className="rounded border p-2"
              value={locale}
              disabled={busy || dirty}
              onChange={e => request(e.target.value as Locale)}
            >
              {snapshot.languages.map(l => (
                <option key={l.code} value={l.code}>
                  {l.displayName ?? l.code}
                </option>
              ))}
            </select>
          </div>
          <p className="text-muted-foreground text-sm">
            基于已保存的原文。仅提交改动字段；清空后恢复回退内容，保存草稿将撤下该字段的已发布译文。切换语言前请保存或放弃修改。
          </p>
          <SavedDrafts
            key={snapshot.revision + locale}
            locale={locale}
            resource={`${kind}:${id}`}
            disabled={dirty || busy}
          />
          {snapshot.fields.map((f, i) => {
            const text = changes[i] ?? f.text;
            return (
              <div
                key={`${f.resource}/${f.field}`}
                className="space-y-1 border-t pt-3 text-sm"
              >
                <p>
                  {f.context} {f.label} ·{' '}
                  {f.source
                    ? '已确认原文'
                    : f.published
                      ? '已发布'
                      : f.text
                        ? '草稿'
                        : '待翻译'}
                  {f.locked ? ' · 已保护' : ''}
                  {f.stale ? ' · 原文已变更，待确认' : ''}
                </p>
                <p className="text-muted-foreground break-words">
                  原文：{f.original || '—'}
                </p>
                <Textarea
                  aria-label={`${f.label} · ${locale}`}
                  disabled={busy}
                  value={text}
                  onChange={e =>
                    setChanges({ ...changes, [i]: e.target.value })
                  }
                />
                <p className="break-words">
                  发布预览：{text.trim() || f.fallback || '隐藏'}
                </p>
                {!f.published && f.text && changes[i] === undefined && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setChanges({ ...changes, [i]: f.text })}
                  >
                    选中此草稿发布
                  </Button>
                )}
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={busy || !dirty}
              onClick={() => request(locale, true)}
            >
              发布译文
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy || !dirty}
              onClick={() => request(locale, false)}
            >
              保存译文草稿
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setChanges({});
                setSnapshot(undefined);
                setMessage('');
              }}
            >
              放弃修改并收起
            </Button>
          </div>
        </>
      )}
      <p role="status">{busy ? '正在处理译文…' : message}</p>
    </section>
  );
}
