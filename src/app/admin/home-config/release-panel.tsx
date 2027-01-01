'use client';
import { MerchTranslations } from '../translations/resource-translations';
import { usePageRead } from '@/components/admin/page-refresh';
import { FormFields } from '@/components/admin/admin-skeleton';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';
import { UtcTime } from '@/components/ui/utc-time';
import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  HomePageClient,
  type HomePageClientProps,
} from '@/components/home/home-page-client';
import { StorefrontContext, type Locale } from '@/hooks/use-i18n';
import type { TranslationDictionary } from '@/lib/i18n/dictionary';
import type { HomePageModule } from '@/types/home-config';
import type { MarketOption } from '@/lib/shopping-preferences';

const endpoint = '/api/admin/home-config/releases';
type Row = {
  id: string;
  revision: number;
  scope: string;
  startsAt: string;
  endsAt: string;
  modules: HomePageModule[];
  editedBy: string;
  publishedBy?: string;
  withdrawnBy?: string;
  restoredFrom?: string;
};
type Preview = {
  data: HomePageClientProps;
  locale: Locale;
  dictionaries: Record<string, TranslationDictionary>;
};
function Frame({ preview, width }: { preview: Preview; width: number }) {
  const [body, setBody] = useState<HTMLElement>();
  return (
    <div className="overflow-auto">
      <iframe
        title="定时版本预览"
        tabIndex={-1}
        width={width}
        height={560}
        className="mx-auto max-w-none"
        srcDoc="<!doctype html><html><head></head><body></body></html>"
        onLoad={event => {
          const doc = event.currentTarget.contentDocument;
          if (!doc) return;
          document
            .querySelectorAll('link[rel=stylesheet],style')
            .forEach(n => doc.head.append(n.cloneNode(true)));
          doc.documentElement.lang = preview.locale;
          setBody(doc.body);
        }}
      />
      {body &&
        createPortal(
          <StorefrontContext.Provider
            value={{
              locale: preview.locale,
              dictionaries: preview.dictionaries,
            }}
          >
            <div inert>
              <HomePageClient {...preview.data} />
            </div>
          </StorefrontContext.Provider>,
          body,
        )}
    </div>
  );
}
const dateInput = (date: string) => date.slice(0, 19);
export function ReleasePanel({
  modules,
  load,
  scheduled,
  start,
}: {
  modules: HomePageModule[];
  load: (modules: HomePageModule[]) => void;
  scheduled: boolean;
  start: () => void;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [markets, setMarkets] = useState<MarketOption[]>();
  const [draft, setDraft] = useState<Row>();
  const [scope, setScope] = useState('store');
  const [country, setCountry] = useState('store');
  const [locale, setLocale] = useState<Locale>('en-US');
  const [width, setWidth] = useState(390);
  const [from, setFrom] = useState('');
  const [until, setUntil] = useState('');
  const [languages, setLanguages] = useState<string[]>([]);
  const [at, setAt] = useState('');
  const [preview, setPreview] = useState<Preview>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const track = usePageRead();
  useEffect(() => {
    if (!scheduled) return;
    const controller = new AbortController();
    const read = fetch(endpoint, { signal: controller.signal })
      .then(async r => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (controller.signal.aborted) return;
        setMessage(value => value === '读取版本失败，请刷新重试' ? '' : value);
        setRows(data.releases);
        setMarkets(data.markets);
        setLanguages(data.languages ?? []);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setMarkets([]);
        setMessage('读取版本失败，请刷新重试');
      });
    track(read);
    return () => controller.abort();
  }, [scheduled, track]);
  function edit(row: Row) {
    setDraft(row);
    setScope(row.scope);
    setCountry(row.scope);
    setFrom(dateInput(row.startsAt));
    setUntil(dateInput(row.endsAt));
    load(row.modules);
  }
  async function send(
    action: 'save' | 'publish' | 'restore' | 'withdraw' | 'preview',
    row?: Row,
  ) {
    setBusy(true);
    setMessage('');
    try {
      const timed = action === 'save' || action === 'restore';
      if (timed && (!from || !until || until <= from))
        throw Error('请填写有效的 UTC 起止时间');
      const response = await fetch(
        action === 'preview' ? '/api/admin/home-config/preview' : endpoint,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action,
            id: row?.id,
            revision: row?.revision,
            scope,
            country,
            locale,
            ...(action === 'preview' &&
              at && { at: new Date(at + 'Z').toISOString() }),
            modules: action === 'save' ? modules : undefined,
            ...(timed && {
              startsAt: new Date(from + 'Z').toISOString(),
              endsAt: new Date(until + 'Z').toISOString(),
            }),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) throw Error(result.error || '版本操作失败，请刷新重试');
      if (action === 'preview') {
        setPreview(result);
        return;
      }
      setRows(old => [result, ...old.filter(r => r.id !== result.id)]);
      if (!result.publishedAt) edit(result);
      else if (draft?.id === result.id) setDraft(undefined);
      setMessage(
        {
          save: '草稿已保存，访客不可见',
          publish: '已按 UTC 时段发布',
          withdraw: '已撤回',
          restore: '已恢复为新草稿，请预览后发布',
        }[action],
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : '操作失败，请重试');
    } finally {
      setBusy(false);
    }
  }
  if (scheduled && !markets)
    return (
      <LoadingRegion className="space-y-4 rounded-lg border p-4">
        <Skeleton className="h-5 w-32" />
        <FormFields count={3} className="grid max-w-5xl gap-3 sm:grid-cols-3" />
        <Skeleton className="h-10 w-64" />
        <FormFields count={3} className="grid max-w-5xl gap-3 sm:grid-cols-3" />
      </LoadingRegion>
    );
  const choices = (
    <>
      <option value="store">通用</option>
      {markets?.map(m => (
        <option key={m.country} value={m.country}>
          {m.name} · {m.country}
        </option>
      ))}
    </>
  );
  const field = 'mt-1 block w-full rounded border bg-background px-2 py-2';
  if (!scheduled)
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button variant="outline" onClick={start}>
          管理定时版本
        </Button>
        保存配置会立即更新通用首页。定时活动请先进入版本管理。
      </div>
    );
  return (
    <fieldset
      disabled={busy}
      className="min-w-0 space-y-4 rounded-lg border p-4 text-sm"
    >
      <legend className="px-2 font-semibold">定时版本 · UTC</legend>
      <p>
        下方模块编辑器只用于草稿。保存时会复制当前轮播和翻译；发布只使用已保存的快照。图片请使用本站静态资源或已上传的
        OSS 素材。
      </p>
      <div className="grid max-w-5xl gap-3 sm:grid-cols-3">
        <label>
          目标市场
          <select
            className={field}
            value={scope}
            onChange={e => {
              setScope(e.target.value);
              setCountry(e.target.value);
            }}
          >
            {choices}
          </select>
        </label>
        <label>
          开始 UTC
          <input
            className={field}
            type="datetime-local"
            step={1}
            value={from}
            onChange={e => setFrom(e.target.value)}
          />
        </label>
        <label>
          结束 UTC
          <input
            className={field}
            type="datetime-local"
            step={1}
            value={until}
            onChange={e => setUntil(e.target.value)}
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => send('save', draft)}>
          {draft ? '更新草稿' : '保存新草稿'}
        </Button>
        {draft && (
          <Button variant="outline" onClick={() => send('save')}>
            另存为新草稿
          </Button>
        )}
        <Button variant="outline" onClick={() => window.location.reload()}>
          退出并重新读取通用版
        </Button>
      </div>
      <p role="status">{message}</p>
      <div className="grid max-w-5xl gap-3 sm:grid-cols-3">
        <label>
          预览市场
          <select
            className={field}
            value={country}
            onChange={e => setCountry(e.target.value)}
          >
            {choices}
          </select>
        </label>
        <label>
          预览语言
          <select
            className={field}
            value={locale}
            onChange={e => setLocale(e.target.value as Locale)}
          >
            <option value="en-US">English</option>
            <option value="zh-CN">中文</option>
            {languages
              .filter(code => !['en-US', 'zh-CN'].includes(code))
              .map(code => (
                <option key={code}>{code}</option>
              ))}
          </select>
        </label>
        <label>
          预览时间 UTC（选填）
          <input
            className={field}
            type="datetime-local"
            value={at}
            onChange={e => setAt(e.target.value)}
          />
        </label>
        <label>
          设备宽度
          <select
            className={field}
            value={width}
            onChange={e => setWidth(Number(e.target.value))}
          >
            <option value="390">手机 · 390px</option>
            <option value="1280">桌面 · 1280px</option>
          </select>
        </label>
      </div>
      <p>恢复将沿用原市场和内容，使用上方新时段创建草稿。</p>
      <div className="max-h-80 overflow-auto">
        {rows.map(row => (
          <article
            key={row.id}
            data-release={row.id}
            className="space-y-2 border-t py-3 break-all"
          >
            {row.publishedBy && !row.withdrawnBy && (
              <MerchTranslations group="快照" root={row.id} />
            )}
            <strong>
              {row.scope} ·{' '}
              {row.withdrawnBy ? '已撤回' : row.publishedBy ? '已发布' : '草稿'}{' '}
              · {row.id} v{row.revision}
            </strong>
            <p>
              <UtcTime value={row.startsAt} /> 至 <UtcTime value={row.endsAt} />{' '}
              UTC
            </p>
            <p className="text-muted-foreground text-sm">
              编辑 {row.editedBy}{' '}
              {row.publishedBy && `· 发布 ${row.publishedBy}`}{' '}
              {row.withdrawnBy && `· 撤回 ${row.withdrawnBy}`}{' '}
              {row.restoredFrom && `· 来自 ${row.restoredFrom}`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => send('preview', row)}>
                预览快照
              </Button>
              {!row.publishedBy ? (
                <>
                  <Button variant="outline" onClick={() => edit(row)}>
                    编辑草稿
                  </Button>
                  <Button onClick={() => send('publish', row)}>发布快照</Button>
                </>
              ) : (
                <>
                  {!row.withdrawnBy && (
                    <Button
                      variant="outline"
                      onClick={() => send('withdraw', row)}
                    >
                      撤回版本
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    onClick={() => send('restore', row)}
                  >
                    恢复为新草稿
                  </Button>
                </>
              )}
            </div>
          </article>
        ))}
      </div>
      {preview && (
        <Dialog open onOpenChange={() => setPreview(undefined)}>
          <DialogContent className="sm:max-w-[95vw]">
            <DialogHeader>
              <DialogTitle>快照预览</DialogTitle>
              <DialogDescription>
                {country} · {preview.locale} · {width}px，只读，不改变购物偏好
              </DialogDescription>
            </DialogHeader>
            <Frame preview={preview} width={width} />
          </DialogContent>
        </Dialog>
      )}
    </fieldset>
  );
}
