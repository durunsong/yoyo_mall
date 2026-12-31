'use client';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { InlineCandidates } from '../translations/inline-candidates';
import { ReviewPanel } from '../translations/review-panel';
import type { ReviewRow } from '@/lib/server/translation-publish';

export function SearchTranslations({
  languages,
  disabled,
  dirty,
  onDirty,
  revision,
}: {
  languages: string[];
  disabled: boolean;
  dirty: boolean;
  onDirty: (value: boolean) => void;
  revision: number;
}) {
  const [locale, select] = useState('');
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [result, setResult] = useState<{ request: string; message: string }>();
  const [attempt, tick] = useState(0);
  const url = `/api/admin/translations?kind=search&scope=preparation&id=global&locale=${encodeURIComponent(locale)}`;
  const request = JSON.stringify([url, attempt, revision]);
  const message = !locale
    ? ''
    : result?.request === request
      ? result.message
      : '正在读取已保存的搜索配置…';
  const refresh = () => tick(i => i + 1);
  useEffect(() => {
    if (!locale) return;
    const controller = new AbortController();
    const { signal } = controller;
    const notify = (message: string) => setResult({ request, message });
    fetch(url, { cache: 'no-store', signal })
      .then(async r => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!signal.aborted) {
          setRows(data.rows);
          notify(data.rows.length ? '' : '暂无可翻译的已启用配置。');
        }
      })
      .catch(() => {
        if (!signal.aborted) notify('加载失败，请重试。');
      });
    return () => controller.abort();
  }, [url, locale, request]);
  if (!languages.length) return null;
  return (
    <section className="mt-4 min-w-0 space-y-3 border-t pt-3 text-sm">
      <p>
        仅翻译已保存的搜索提示、名称和别名。改稿不会更换查询词、目标或市场。自动翻译在后台运行，完成后请刷新候选。
      </p>
      <label className="block">
        搜索译文语言
        <select
          className="shop-field block w-full max-w-md px-3"
          value={locale}
          disabled={dirty || disabled}
          onChange={e => {
            select(e.target.value);
            setRows([]);
            setResult(undefined);
          }}
        >
          <option value="">选择目标语言</option>
          {languages.map(l => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </label>
      {locale && (
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={refresh}
        >
          刷新搜索候选
        </Button>
      )}
      <p role="status">{message}</p>
      {rows.length > 0 && (
        <>
          <InlineCandidates
            rows={rows}
            url={url}
            refresh={refresh}
            dirty={onDirty}
            disabled={disabled || !!message}
          />
          <fieldset
            disabled={disabled || dirty || !!message}
            className="min-w-0"
          >
            <ReviewPanel locale={locale} rows={rows} zh reload={refresh} />
          </fieldset>
        </>
      )}
    </section>
  );
}
