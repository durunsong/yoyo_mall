'use client';
import { usePageRead } from '@/components/admin/page-refresh';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { InlineCandidates } from '../translations/inline-candidates';
import { ReviewPanel } from '../translations/review-panel';
import type { ReviewRow } from '@/lib/server/translation-publish';

export function ResourceTranslations({
  group,
  root = 'global',
  languages,
  disabled,
  dirty,
  onDirty,
  revision,
}: {
  group?:
    | '首页'
    | '轮播'
    | '公告'
    | '站点'
    | '快照'
    | '服务'
    | '活动'
    | '邮件'
    | '订单通知';
  root?: string;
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
  const marketing = group === '活动' || group === '邮件';
  const url = `/api/admin/translations?kind=${group === '订单通知' ? 'notice' : marketing ? 'marketing' : group === '服务' ? 'service' : group ? 'merch' : 'search'}&scope=preparation&id=${encodeURIComponent(root)}&locale=${encodeURIComponent(locale)}`;
  const request = JSON.stringify([url, attempt, revision]);
  const message = !locale
    ? ''
    : result?.request === request
      ? result.message
      : '正在读取已保存的配置…';
  const refresh = () => tick(i => i + 1);
  const track = usePageRead();
  useEffect(() => {
    if (!locale) return;
    const controller = new AbortController();
    const { signal } = controller;
    const notify = (message: string) => setResult({ request, message });
    const read = fetch(url, { cache: 'no-store', signal })
      .then(async r => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!signal.aborted) {
          const subset: ReviewRow[] = data.rows.filter(
            (r: ReviewRow) =>
              !group ||
              group === '快照' ||
              {
                活动: /^promotion:/,
                订单通知: /^notice:/,
                邮件: /^mail:/,
                服务: /^(section|link|page|policy):/,
                首页: /^module:/,
                轮播: /^banner:/,
                公告: /^announcement:/,
                站点: /^(settings:|brand$|detail$)/,
              }[group].test(r.resource),
          );
          setRows(subset);
          notify(subset.length ? '' : '暂无可翻译的已启用配置。');
        }
      })
      .catch(() => {
        if (!signal.aborted) notify('加载失败，请重试。');
      });
    track(read);
    return () => controller.abort();
  }, [url, locale, request, group, track]);
  if (!languages.length) return null;
  return (
    <section className="mt-4 min-w-0 space-y-3 border-t pt-3 text-sm">
      <p>
        {group === '订单通知'
          ? '仅翻译模板，保留全部变量。标题和正文必须完整审核后才能生效，不会重新发送历史通知。'
          : marketing
            ? '只翻译已保存的原文。请逐项核对优惠承诺，审核并发布全部字段；发布译文不会发送邮件。'
            : group === '服务'
              ? '政策及服务正文仅生成候选，请在服务编辑器载入候选、保存并走业务审批。页面需要标题、正文及配图替代文案全部发布后才展示。'
              : group
                ? '仅编辑已保存的文案。请先保存原文，再刷新候选；审核与发布不会更改图片、链接或投放范围。'
                : '仅翻译已保存的搜索提示、名称和别名。改稿不会更换查询词、目标或市场。自动翻译在后台运行，完成后请刷新候选。'}
      </p>
      <label className="block">
        {group ?? '搜索'}译文语言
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
          {languages
            .filter(
              l =>
                (!marketing && group !== '订单通知') ||
                !['zh-CN', 'en-US'].includes(l),
            )
            .map(l => (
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
          刷新{group ?? '搜索'}候选
        </Button>
      )}
      <p role="status">{message}</p>
      {rows.length > 0 && (
        <>
          {(group === '服务' || group === '订单通知' || marketing) && (
            <details className="space-y-2 break-all">
              <summary className="cursor-pointer">
                预览已保存的候选 · 不代表已发布
              </summary>
              {rows
                .filter(r => r.candidate && !r.stale && r.review !== 'rejected')
                .map(r => (
                  <div key={r.key}>
                    <strong>{r.context ?? `${r.resource} · ${r.field}`}</strong>
                    <p lang={locale} className="whitespace-pre-line">
                      {r.candidate}
                    </p>
                  </div>
                ))}
            </details>
          )}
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

export function MerchTranslations({
  group,
  root,
}: {
  group:
    | '首页'
    | '轮播'
    | '公告'
    | '站点'
    | '快照'
    | '服务'
    | '活动'
    | '邮件'
    | '订单通知';
  root?: string;
}) {
  const [dirty, setDirty] = useState(false);
  const [languages, setLanguages] = useState<string[]>();
  const [error, fail] = useState(false);
  async function load() {
    try {
      fail(false);
      const response = await fetch('/api/admin/campaign-copy?languages=1', {
        cache: 'no-store',
      });
      if (!response.ok) throw Error();
      setLanguages(await response.json());
    } catch {
      fail(true);
    }
  }
  return (
    <details
      className="min-w-0 rounded-lg border bg-white p-3 text-sm"
      data-merch={group}
      onToggle={e => {
        if (e.currentTarget.open && !languages) void load();
      }}
    >
      <summary className="cursor-pointer font-medium">
        {group}多语言文案{dirty ? ' · 尚未保存' : ''}
      </summary>
      {error ? (
        <Button type="button" variant="outline" onClick={load}>
          读取失败，重试
        </Button>
      ) : languages ? (
        <ResourceTranslations
          group={group}
          root={root}
          languages={languages}
          dirty={dirty}
          onDirty={setDirty}
          disabled={false}
          revision={0}
        />
      ) : (
        <p role="status">正在加载语言…</p>
      )}
    </details>
  );
}
