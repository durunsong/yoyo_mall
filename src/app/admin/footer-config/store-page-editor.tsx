'use client';
import { AdminEmptyState } from '@/components/admin/empty-state';
import { AdminFormSkeleton } from '@/components/admin/admin-skeleton';
import { ArrowUpRight } from 'lucide-react';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ImageUpload } from '@/components/admin/image-upload';
import { StoreArticle } from '@/components/content/store-article';
import { pageInput, type PageInput } from '@/lib/navigation/store-pages';
import type { MarketOption } from '@/lib/shopping-preferences';

const endpoint = '/api/admin/store-pages';
const initial: PageInput = {
  scope: 'store',
  locale: 'en-US',
  slug: '',
  title: '',
  body: '',
  image: '',
  alt: '',
  header: true,
  footer: true,
  order: 1,
};
type Page = Pick<PageInput, 'scope' | 'locale' | 'slug'> & {
  id: string;
  revision: number;
  published: number | null;
  versions: (Omit<PageInput, 'scope' | 'locale' | 'slug'> & {
    version: number;
  })[];
};
async function list(
  signal?: AbortSignal,
): Promise<{ pages: Page[]; markets: MarketOption[] }> {
  const response = await fetch(endpoint, { signal, cache: 'no-store' });
  if (!response.ok) throw Error('页面列表加载失败，请刷新重试');
  return response.json();
}
function content(page: Page): PageInput {
  const { slug, scope, locale } = page;
  const { title, body, image, alt, order, header, footer } = page.versions[0];
  return {
    slug,
    scope,
    locale,
    title,
    body,
    image,
    alt,
    order,
    header,
    footer,
  };
}
export function StorePageEditor() {
  const [data, setData] = useState(initial);
  const [library, setLibrary] = useState<Awaited<ReturnType<typeof list>>>();
  const [selected, setSelected] = useState<Page>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const update = (patch: Partial<PageInput>) =>
    setData(old => ({ ...old, ...patch }));
  useEffect(() => {
    const c = new AbortController();
    list(c.signal)
      .then(value => {
        if (!c.signal.aborted) setLibrary(value);
      })
      .catch(() => {
        if (!c.signal.aborted) setMessage('页面列表加载失败，请刷新重试');
      });
    return () => c.abort();
  }, []);
  const saved = selected && content(selected);
  const dirty =
    !saved ||
    (Object.keys(saved) as (keyof PageInput)[]).some(
      key => saved[key] !== data[key],
    );
  function edit(page?: Page) {
    setSelected(page);
    setData(page ? content(page) : initial);
    setMessage('');
  }
  async function send(action: 'save' | 'publish' | 'withdraw') {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          id: selected?.id,
          revision: selected?.revision,
          published: selected?.published,
          data: action === 'save' ? data : undefined,
        }),
      });
      const row = await response.json();
      if (!response.ok) throw Error(row.error);
      const current = await list();
      setLibrary(current);
      edit(current.pages.find(p => p.id === row.id));
      setMessage(
        {
          save: '草稿已保存，尚未发布',
          publish: '页面和导航已发布',
          withdraw: '页面已下线，导航入口已撤下',
        }[action],
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : '操作失败，请刷新重试',
      );
    } finally {
      setBusy(false);
    }
  }
  if (!library && !message) {
    return (
      <div id="store-pages" className="scroll-mt-20">
        <AdminFormSkeleton />
      </div>
    );
  }
  const select = 'block w-full rounded-md border bg-background p-2';
  return (
    <section
      aria-label="自定义页面"
      id="store-pages"
      className="scroll-mt-20 space-y-4 rounded-lg border p-4 text-sm"
    >
      <h2 className="text-base font-semibold">自定义页面与导航</h2>
      <p>
        同一路径可为不同市场和语言分别发布。市场专版优先，缺少专版时使用同语言通用页。政策仍需在服务资料中单独审核。
      </p>
      <p role="status">{message}</p>
      <fieldset className="min-w-0 space-y-4" disabled={!library || busy}>
        <label>
          选择页面
          <select
            className={select}
            value={selected?.id ?? ''}
            onChange={e =>
              edit(library?.pages.find(p => p.id === e.target.value))
            }
          >
            <option value="">新建页面</option>
            {library?.pages.map(p => (
              <option value={p.id} key={p.id}>
                {p.scope} · {p.locale} · {p.slug} ·{' '}
                {p.published ? `已发布 v${p.published}` : '未上线'}
              </option>
            ))}
          </select>
        </label>
        <div className="grid max-w-5xl gap-3 sm:grid-cols-3">
          <label>
            页面市场
            <select
              disabled={!!selected}
              value={data.scope}
              className={select}
              onChange={e => update({ scope: e.target.value })}
            >
              <option value="store">通用</option>
              {library?.markets.map(m => (
                <option key={m.country} value={m.country}>
                  {m.name} · {m.country}
                </option>
              ))}
            </select>
          </label>
          <label>
            页面语言
            <select
              disabled={!!selected}
              value={data.locale}
              className={select}
              onChange={e =>
                update({ locale: e.target.value as PageInput['locale'] })
              }
            >
              <option value="en-US">English</option>
              <option value="zh-CN">中文</option>
            </select>
          </label>
          <label>
            路径 /pages/
            <Input
              disabled={!!selected}
              value={data.slug}
              placeholder="size-guide"
              onChange={e => update({ slug: e.target.value })}
            />
          </label>
        </div>
        <label className="block max-w-2xl">
          页面标题与导航名称
          <Input
            value={data.title}
            onChange={e => update({ title: e.target.value })}
          />
        </label>
        <label className="block">
          页面正文
          <Textarea
            value={data.body}
            onChange={e => update({ body: e.target.value })}
          />
        </label>
        <div className="grid max-w-4xl gap-4 sm:grid-cols-2">
          <div>
            <ImageUpload
              value={data.image ? [data.image] : []}
              maxFiles={1}
              onChange={urls => update({ image: urls[0] || '' })}
            />
          </div>
          <label>
            图片替代文本
            <Input
              value={data.alt}
              onChange={e => update({ alt: e.target.value })}
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label>
            <input
              type="checkbox"
              checked={data.header}
              onChange={e => update({ header: e.target.checked })}
            />{' '}
            顶部导航
          </label>
          <label>
            <input
              type="checkbox"
              checked={data.footer}
              onChange={e => update({ footer: e.target.checked })}
            />{' '}
            页脚导航
          </label>
          <label>
            导航排序
            <Input
              type="number"
              className="max-w-32"
              min={0}
              max={9999}
              value={data.order}
              onChange={e => update({ order: Number(e.target.value) })}
            />
          </label>
        </div>
        <details>
          <summary>素材库与版本引用</summary>
          {library &&
            !library.pages.some(p => p.versions.some(v => v.image)) && (
              <AdminEmptyState
                compact
                title="暂无页面素材"
                description="保存带图片的页面版本后，可在这里查看图片和引用它的版本。"
              />
            )}
          <ul className="max-h-64 divide-y overflow-auto">
            {library?.pages.flatMap(p =>
              p.versions
                .filter(v => v.image)
                .map(v => (
                  <li
                    className="flex flex-wrap items-center gap-2 py-2"
                    key={p.id + ':' + v.version}
                  >
                    <a
                      className="record-link min-w-0 flex-auto basis-48 rounded-lg text-sm"
                      href={v.image}
                      rel="noreferrer"
                      target="_blank"
                    >
                      <span>
                        <span className="text-muted-foreground block text-xs">
                          {p.scope} · {p.locale} / {p.slug}
                        </span>
                        v{v.version} · {v.alt}
                      </span>
                      <ArrowUpRight
                        aria-hidden="true"
                        className="text-muted-foreground size-4 shrink-0"
                      />
                    </a>
                    <Button
                      variant="outline"
                      onClick={() => update({ image: v.image, alt: v.alt })}
                    >
                      使用此素材
                    </Button>
                  </li>
                )),
            )}
          </ul>
        </details>
        <details>
          <summary>预览页面和导航</summary>
          {pageInput.safeParse(data).success ? (
            <>
              <p>
                {[data.header ? '顶部' : '', data.footer ? '页脚' : '']
                  .filter(Boolean)
                  .join(' / ')}{' '}
                · {data.title} → /pages/{data.slug}
              </p>
              <StoreArticle page={data} />
            </>
          ) : (
            <p>请检查路径、标题、正文或图片替代文本。</p>
          )}
        </details>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => send('save')}>保存页面草稿</Button>
          <Button
            disabled={dirty || selected?.published === selected?.revision}
            onClick={() => send('publish')}
          >
            发布页面
          </Button>
          <Button
            variant="outline"
            disabled={!selected?.published}
            onClick={() => send('withdraw')}
          >
            撤下页面
          </Button>
        </div>
      </fieldset>
    </section>
  );
}
