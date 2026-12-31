'use client';
import { TranslationsSkeleton } from '@/components/admin/admin-skeleton';
import { MerchTranslations } from './resource-translations';
import { Budget } from './budget';
import { Services } from './services';
import { Terms } from './terms';
import { ReviewPanel } from './review-panel';
import { DraftActions } from '../translations/draft-actions';
import { useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ListSearch } from '@/components/ui/input';
import { useI18n } from '@/hooks/use-i18n';
import { useInventory, labels } from './workbench';
import type { Locale } from '@/lib/i18n/locale';
export default function Translations({
  languages,
}: {
  languages: { code: string; displayName?: string }[];
}) {
  const zh = useI18n().locale === 'zh-CN';
  const [locale, setLocale] = useState<Locale>(
    languages.find(l => l.code === 'en-US')?.code ?? languages[0]?.code ?? '',
  );
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [kind, setKind] = useState('');
  const [pages, setPages] = useState<string[]>([]);
  const after = pages.at(-1);
  const scope = kind
    ? `&kind=${kind}&scope=preparation${after ? '&after=' + encodeURIComponent(after) : ''}`
    : '';
  const { result, error, reload } = useInventory(locale, undefined, scope);
  const next = result?.scan?.next;
  const rows = (result?.rows ?? []).filter(r =>
    `${r.resource} ${r.field} ${r.original}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const required = rows.filter(r => r.required);
  const filtered = rows.filter(
    r => !status || r.status === status || r.review === status,
  );
  const label = (key: string) => labels[key]?.[zh ? 0 : 1] ?? key;
  return (
    <div className="@container space-y-6">
      <h1 className="text-2xl font-semibold">
        {zh ? '翻译中心' : 'Translation center'}
      </h1>
      <div className="flex flex-wrap gap-3 text-sm">
        {['product', 'category','search','merch','service','marketing','notice'].map(type => (
          <a className="underline" key={type} href={`/admin/translations?backfill=${encodeURIComponent(locale)}&kind=${type}`}>
            {type==='notice'?(zh?'历史补译 · 订单通知':'Backfill notifications'):type==='marketing'?(zh?'历史补译 · 活动与邮件':'Backfill offers and mail'):type==='service'?(zh?'历史补译 · 导航与服务':'Backfill services'):type==='merch' ? (zh?'历史补译 · 装修与公告':'Backfill merchandising') : type==='search' ? (zh?'历史补译 · 搜索配置':'Backfill search prompts') : zh ? (type === 'product' ? '历史补译 · 在售商品' : '历史补译 · 启用分类') : (type === 'product' ? 'Backfill products' : 'Backfill categories')}
          </a>
        ))}
      </div>
      <MerchTranslations group="订单通知" />
      <Budget />
      <Services key={'service-' + locale} locale={locale} />
      <Terms key={locale} locale={locale} />
      <div className="grid grid-cols-1 items-end gap-4 text-sm @xs:grid-cols-2 @4xl:grid-cols-[9rem_12rem_minmax(0,28rem)_10rem_max-content]">
        <label className="grid min-w-0 gap-1.5">
          {zh ? '目标语言' : 'Target language'}
          <select
            className="h-10 w-full"
            value={locale}
            onChange={e => {
              setPages([]);
              setLocale(e.target.value as Locale);
            }}
          >
            {languages.map(({ code, displayName }) => (
              <option key={code} value={code}>
                {displayName ??
                  new Intl.DisplayNames([code], { type: 'language' }).of(
                    code,
                  ) ??
                  code}
              </option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-1.5">
          {zh ? '盘点范围' : 'Inventory scope'}
          <select
            value={kind}
            onChange={e => {
              setKind(e.target.value);
              setPages([]);
            }}
            className="h-10 w-full"
          >
            <option value="">{zh ? '公开覆盖率' : 'Public coverage'}</option>
            <option value="product">
              {zh
                ? '商品准备清单（含草稿）'
                : 'Product preparation (including drafts)'}
            </option>
            <option value="category">
              {zh ? '分类准备清单' : 'Category preparation'}
            </option>
          </select>
        </label>
        <label className="grid min-w-0 gap-1.5">
          {zh ? '资源筛选' : 'Filter resources'}
          <ListSearch
            type="search"
            clearable
            clearLabel={zh ? '清空输入' : 'Clear search'}
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </label>
        <label className="grid min-w-0 gap-1.5">
          {zh ? '状态' : 'Status'}
          <select
            className="h-10 w-full"
            value={status}
            onChange={e => setStatus(e.target.value)}
          >
            <option value="">{zh ? '全部' : 'All'}</option>
            {Object.keys(labels).map(k => (
              <option key={k} value={k}>
                {label(k)}
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          variant="outline"
          onClick={reload}
          className="gap-2 rounded-lg shadow-none"
        >
          <RefreshCw aria-hidden="true" className="size-4" />
          {zh ? '重新扫描' : 'Rescan'}
        </Button>
      </div>
      {!kind && (
        <>
          <DraftActions
            key={'draft-' + locale}
            locale={locale}
            rows={filtered}
            refresh={reload}
            center
          />
          <ReviewPanel
            key={'review-' + locale}
            zh={zh}
            locale={locale}
            rows={filtered}
            reload={reload}
          />
        </>
      )}
      {error ? (
        <p role="alert">
          {zh ? '读取失败，请重新扫描' : 'Could not load. Rescan to retry.'}
        </p>
      ) : !result ? (
        <TranslationsSkeleton resultsOnly />
      ) : (
        <>
          {kind ? (
            <section className="flex flex-wrap gap-3">
              <p>
                {zh
                  ? '准备清单仅统计本页，不计入公开覆盖率。'
                  : 'Preparation uses this page only, separate from public coverage.'}
              </p>
              <button
                disabled={!pages.length}
                onClick={() => setPages(pages.slice(0, -1))}
              >
                {zh ? '上一页' : 'Previous'}
              </button>
              <button
                disabled={!next}
                onClick={() => next && setPages([...pages, next])}
              >
                {zh ? '下一页' : 'Next'}
              </button>
            </section>
          ) : (
            <>
              <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-white p-5">
                <div>
                  <p className="text-sm">
                    {zh ? '必译字段 · 已发布' : 'Required fields · Published'}
                  </p>
                  <strong className="text-3xl tabular-nums">
                    {required.filter(r => r.status === 'published').length} /{' '}
                    {required.length}
                  </strong>
                </div>
                <p className="text-sm">
                  {zh
                    ? '静态词典（单独检查）'
                    : 'Static dictionary (separate check)'}{' '}
                  ·{' '}
                  {result.dictionary
                    ? zh
                      ? '完整'
                      : 'Complete'
                    : zh
                      ? '待补齐'
                      : 'Incomplete'}
                </p>
              </section>
              <p className="text-sm text-slate-600">
                {zh
                  ? '在用资源有原文的字段计入分母。回退、草稿与来源未确认的旧译文不算完成。交易通知模板随代码检查，不扫描历史消息。'
                  : 'Only active fields with source copy count. Fallbacks, drafts and unverified translations do not count as published. Transaction templates are checked separately, never customer messages.'}
              </p>
            </>
          )}
          <p role="status">
            {zh ? '筛选结果' : 'Matching fields'} · {filtered.length}
          </p>
          <ul className="bg-card divide-y overflow-hidden rounded-lg border empty:hidden">
            {filtered.map(row => (
              <li key={row.key}>
                <a
                  className="record-link group text-sm sm:px-4 sm:py-3"
                  href={`${row.editor}?translate=${row.key}&target=${locale}${row.owner ? `&owner=${encodeURIComponent(row.owner)}` : ''}`}
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <span className="min-w-0">
                      <span className="text-muted-foreground mb-1 block text-xs">
                        {row.resource} · {row.field}
                        {!row.required && (zh ? ' · 选填' : ' · Optional')}
                      </span>
                      <span className="line-clamp-2 font-medium group-hover:underline group-hover:underline-offset-4">
                        {row.original || row.text}
                      </span>
                    </span>
                    <span className="text-muted-foreground text-xs sm:shrink-0">
                      {label(row.status)}
                      {row.review &&
                        row.review !== row.status &&
                        ` · ${label(row.review)}`}
                    </span>
                  </span>
                  <ArrowRight
                    aria-hidden="true"
                    className="text-muted-foreground size-4 shrink-0"
                  />
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
