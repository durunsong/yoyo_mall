'use client';
import { AdminEmptyState } from '@/components/admin/empty-state';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '@/hooks/use-i18n';
import type { summarizeSearch } from '@/lib/products/search-outcomes';
export type SearchReport = ReturnType<typeof summarizeSearch> | null;
export function SearchSummary({ report }: { report: SearchReport }) {
  const zh = useI18n().locale === 'zh-CN';
  const [market, setMarket] = useState('');
  const [locale, setLocale] = useState('');
  if (!report)
    return (
      <p>
        {zh
          ? '搜索统计未启用或暂不可用'
          : 'Search analytics disabled or unavailable'}
      </p>
    );
  const rows = report.groups.filter(
    g => (!market || market === g.market) && (!locale || locale === g.locale),
  );
  const total = rows.reduce((s, r) => s + r.total, 0);
  const empty = rows.reduce((s, r) => s + r.empty, 0);
  return (
    <section
      aria-label={zh ? '搜索统计' : 'Search analytics'}
      className="space-y-3 rounded-lg border bg-white p-4 text-sm"
    >
      <h2 className="text-lg font-semibold">
        {zh ? '搜索统计' : 'Search analytics'}
      </h2>
      <div className="flex flex-wrap items-center gap-3">
        <select
          className="rounded border p-2"
          aria-label={zh ? '搜索市场' : 'Search market'}
          value={market}
          onChange={e => setMarket(e.target.value)}
        >
          <option value="">{zh ? '全部市场' : 'All markets'}</option>
          {Array.from(new Set(report.groups.map(g => g.market))).map(m => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <select
          className="rounded border p-2"
          aria-label={zh ? '搜索语言' : 'Search language'}
          value={locale}
          onChange={e => setLocale(e.target.value)}
        >
          <option value="">{zh ? '全部语言' : 'All languages'}</option>
          <option>zh-CN</option>
          <option>en-US</option>
        </select>
        <p role="status">
          {zh ? '零结果 / 有效提交' : 'No results / valid searches'}: {empty} /{' '}
          {total} · {total ? `${((empty * 100) / total).toFixed(1)}%` : '—'}
        </p>
      </div>
      {!rows.length &&
        (market || locale ? (
          <AdminEmptyState
            compact
            title={zh ? '没有符合条件的搜索记录' : 'No matching searches'}
            description={
              zh
                ? '试试其他市场或语言。'
                : 'Try a different market or language.'
            }
            action={{
              label: zh ? '清空筛选' : 'Clear filters',
              onClick: () => {
                setMarket('');
                setLocale('');
              },
            }}
          />
        ) : (
          <AdminEmptyState
            compact
            title={zh ? '区间内暂无搜索记录' : 'No searches in this period'}
            description={
              zh
                ? '记录到有效搜索后，可在这里查看搜索词和命中情况。'
                : 'Search terms and hits will appear after a valid search.'
            }
          />
        ))}
      <ul className="divide-y empty:hidden">
        {rows.map(g => (
          <li
            key={JSON.stringify([g.market, g.locale, g.term])}
            className="flex flex-wrap items-center justify-between gap-2 py-3"
          >
            <strong className="break-all">{g.term}</strong>
            <span className="text-muted-foreground [overflow-wrap:anywhere]">
              {g.market} · {g.locale} ·{' '}
              {zh ? '零结果 / 提交' : 'Empty / submitted'} {g.empty} / {g.total}{' '}
              · {zh ? '累计命中' : 'Hits'} {g.hits} · {zh ? '点击' : 'Clicks'}{' '}
              {g.clicks}
            </span>
            {g.empty > 0 && (
              <a
                className="hover:bg-muted inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 font-medium"
                href={`/admin/settings?${new URLSearchParams({ alias: g.term, language: g.locale, market: g.market })}#search-prompts`}
              >
                {zh ? '补充同义词' : 'Add synonym'}
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
