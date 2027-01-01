'use client';
import { AgreementEditor } from './agreement-editor';
import {
  AgreementBody,
  AgreementDialog,
} from '@/components/content/agreement-dialog';
import { isAgreement, completeRelease } from '@/lib/agreements';
import { usePageRead } from '@/components/admin/page-refresh';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { editableTopics, serviceTitle, topics } from '@/lib/navigation/support';
import type { Locale } from '@/lib/i18n/locale';

const endpoint = '/api/admin/service-releases';
async function send(body: object) {
  const response = await fetch(endpoint, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error((await response.json()).error);
}
type Snapshot = {
  binding?: string;
  languages: string[];
  candidate?: string[];
  original?: string[];
  outdated: boolean;
  revision: number;
  paragraphs: string[];
  published: string[];
  source?: string;
  publishedVersion?: number;
};
export function ServiceEditor({ refresh }: { refresh: () => void }) {
  const [locale, language] = useState<Locale>('zh-CN');
  const [slug, topic] = useState<(typeof editableTopics)[number]>('returns');
  const [languages, setLanguages] = useState<string[]>([]);
  const [data, loaded] = useState<Snapshot>();
  const [values, edit] = useState<string[]>([]);
  const [source, setSource] = useState('');
  const [error, fail] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, reload] = useState(0);
  function reset() {
    loaded(undefined);
    fail('');
    setSource('');
    reload(n => n + 1);
  }
  const track = usePageRead();
  useEffect(() => {
    const controller = new AbortController();
    const read = fetch(`${endpoint}?locale=${locale}&slug=${slug}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async r => {
        if (!r.ok) throw new Error();
        const snapshot: Snapshot = await r.json();
        if (!controller.signal.aborted) {
          setLanguages(snapshot.languages);
          fail('');
          loaded(snapshot);
          edit(snapshot.paragraphs);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) fail('读取失败，请重试');
      });
    track(read);
    return () => controller.abort();
  }, [locale, slug, attempt, track]);
  async function submit(action: 'approve' | 'save' | 'withdraw') {
    if (!data) return;
    setBusy(true);
    fail('');
    try {
      await send({
        action,
        locale,
        slug,
        revision: data.revision,
        ...(action === 'approve'
          ? { source }
          : action === 'save'
            ? { paragraphs: values, binding: data.binding }
            : {}),
      });
      toast.success(
        action === 'save'
          ? '草稿已保存，待审批'
          : action === 'approve'
            ? '已核准发布'
            : '已撤回',
      );
      reset();
      refresh();
    } catch (e) {
      fail(e instanceof Error ? e.message : '操作失败');
    } finally {
      setBusy(false);
    }
  }
  const dirty = JSON.stringify(values) !== JSON.stringify(data?.paragraphs);
  return (
    <section className="rounded-lg border p-4" aria-label="服务内容审批">
      <h2 className="font-semibold">服务内容审批</h2>
      <p className="text-muted-foreground mt-1 text-sm">
        注册时展示服务条款和隐私政策，可在下方分别导入和预览。仅适用于原站点。每种语言单独审批，草稿不会替换线上内容。切换内容语言或服务页面前，请先保存草稿。
      </p>
      <fieldset disabled={busy} className="mt-3 min-w-0 space-y-3">
        <div className="flex flex-wrap gap-3">
          <select
            aria-label="内容语言"
            className="rounded-md border p-2"
            value={locale}
            onChange={e => {
              language(e.target.value as Locale);
              reset();
            }}
          >
            <option value="zh-CN">简体中文</option>
            <option value="en-US">英文</option>
            {languages.map(code => (
              <option key={code}>{code}</option>
            ))}
          </select>
          <select
            aria-label="服务页面"
            className="rounded-md border p-2"
            value={slug}
            onChange={e => {
              topic(e.target.value as typeof slug);
              reset();
            }}
          >
            {editableTopics.map(t => (
              <option key={t} value={t}>
                {serviceTitle(t, 'zh-CN')}
              </option>
            ))}
          </select>
        </div>
        {data && (
          <>
            <div
              className="bg-muted space-y-1 rounded-md p-3 text-sm [overflow-wrap:anywhere]"
              role="region"
              aria-label="线上版本"
            >
              <p>
                线上版本：
                {data.published.length
                  ? data.source
                    ? `v${data.publishedVersion} · ${data.source}`
                    : '原站点核准版'
                  : '暂无'}
              </p>
              {isAgreement(slug)
                ? data.published[0] && (
                    <AgreementDialog
                      title={serviceTitle(slug, locale)}
                      body={data.published[0]}
                      locale={locale}
                    >
                      <button
                        type="button"
                        className="underline underline-offset-4"
                      >
                        {serviceTitle(slug, locale)}
                      </button>
                    </AgreementDialog>
                  )
                : data.published.map((line, i) => (
                    <p key={i} lang={locale} className="whitespace-pre-line">
                      {line}
                    </p>
                  ))}
            </div>
            {languages.includes(locale) && (
              <div className="space-y-2 text-sm break-words">
                <p>
                  {data.binding
                    ? '核准原文：' + data.binding.split(':')[0]
                    : '缺少适用的原文审批'}
                </p>
                {data.original?.map((text, i) =>
                  isAgreement(slug) ? (
                    <AgreementBody
                      key={i}
                      body={text}
                      locale={data.binding!.split(':')[0]}
                    />
                  ) : (
                    <p className="whitespace-pre-line" key={i}>
                      {text}
                    </p>
                  ),
                )}
                {data.candidate?.some(Boolean) && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={dirty}
                    onClick={() =>
                      edit(
                        data.candidate!.map(
                          (line, i) => line || values[i] || '',
                        ),
                      )
                    }
                  >
                    载入候选
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={reset}
                  disabled={dirty}
                >
                  刷新审批资料
                </Button>
              </div>
            )}
            {isAgreement(slug) ? (
              <AgreementEditor
                slug={slug}
                locale={locale}
                body={values[0] ?? ''}
                edit={body => edit([body])}
                setBusy={setBusy}
              />
            ) : (
              topics[slug].map((name, i) => (
                <label key={name} className="grid gap-1 text-sm">
                  {name}
                  <Textarea
                    lang={locale}
                    value={values[i] ?? ''}
                    maxLength={5000}
                    onChange={e => {
                      const next = values.slice();
                      next[i] = e.target.value;
                      edit(next);
                    }}
                  />
                </label>
              ))
            )}
            <Button
              type="button"
              variant="outline"
              disabled={
                (languages.includes(locale) && !data.binding) ||
                !completeRelease(slug, values)
              }
              onClick={() => submit('save')}
            >
              保存待审稿
            </Button>
            <label className="grid max-w-md gap-1 text-sm">
              审批来源
              <Input
                value={source}
                onChange={e => setSource(e.target.value)}
                maxLength={240}
                placeholder="审批单号或可追溯记录"
              />
            </label>
            <div className="flex flex-wrap gap-3">
              <Button
                disabled={
                  data.outdated ||
                  !source.trim() ||
                  !data.revision ||
                  dirty ||
                  !completeRelease(slug, values)
                }
                onClick={() => submit('approve')}
              >
                核准并发布
              </Button>
              <Button
                variant="outline"
                disabled={!data.published.length || dirty}
                onClick={() => submit('withdraw')}
              >
                撤回线上版本
              </Button>
            </div>
          </>
        )}
        {error && (
          <p role="alert">
            {error}{' '}
            <Button variant="outline" onClick={reset}>
              重新加载
            </Button>
          </p>
        )}
        {!data && !error && (
          <LoadingRegion className="space-y-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-10 max-w-md" />
          </LoadingRegion>
        )}
      </fieldset>
    </section>
  );
}
export function VerifyContact({
  id,
  updatedAt,
  refresh,
}: {
  id: string;
  updatedAt: string;
  refresh: () => void;
}) {
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex min-w-48 items-center gap-1">
      <Input
        aria-label="联系核验来源"
        disabled={busy}
        value={source}
        onChange={e => setSource(e.target.value)}
        maxLength={240}
      />
      <Button
        size="sm"
        variant="outline"
        disabled={!source.trim() || busy}
        onClick={async () => {
          setBusy(true);
          try {
            await send({ action: 'verify', source, id, updatedAt });
            toast.success('已核验');
            refresh();
          } catch (e) {
            toast.error(e instanceof Error ? e.message : '操作失败');
          } finally {
            setBusy(false);
          }
        }}
      >
        核验联系信息
      </Button>
    </div>
  );
}
