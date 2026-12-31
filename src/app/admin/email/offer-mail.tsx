'use client';
import { usePageRead } from '@/components/admin/page-refresh';
import { useState, useEffect } from 'react';
import { MerchTranslations } from '../translations/resource-translations';
import type { Edition } from '@/lib/email/campaign-template';
import type { mailOptions } from '@/lib/server/campaigns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
const url = '/api/admin/email/send';
const example = {
  locale: 'en-US',
  subject: 'Your offer: {{title}}',
  body: '<p>Use {{code}} · {{amount}} {{currency}} · {{date}}</p>{{unsubscribe}}',
  revision: 0,
};
export function OfferMail({
  edition,
  change,
}: {
  edition: Edition;
  change: (v: Edition) => void;
}) {
  const { couponId } = edition;
  const [data, set] = useState<Awaited<ReturnType<typeof mailOptions>>>();
  const [message, say] = useState('');
  const [attempt, refresh] = useState(0);
  const [busy, lock] = useState(false);
  const track = usePageRead();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const read = fetch(url + '?couponId=' + encodeURIComponent(couponId), {
      signal,
      cache: 'no-store',
    })
      .then(async r => {
        if (!r.ok) throw Error();
        const result = await r.json();
        if (signal.aborted) return;
        say(value => value === '读取失败，请重试。' ? '' : value);
        set(result);
      })
      .catch(() => {
        if (!signal.aborted) say('读取失败，请重试。');
      });
    track(read);
    return () => controller.abort();
  }, [couponId, attempt, track]);
  const source = data?.source ?? example;
  async function save(form: HTMLFormElement) {
    const input = Object.fromEntries(new FormData(form));
    lock(true);
    try {
      const r = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, couponId, revision: source.revision }),
      });
      if (!r.ok) {
        say((await r.json()).error || '请检查原文或刷新版本');
        return;
      }
      say('已保存翻译原文。原有扩展语言版本需重新审核。');
      refresh(i => i + 1);
      change({
        ...edition,
        templates: Object.fromEntries(
          Object.entries(edition.templates).filter(([l]) =>
            ['en-US', 'zh-CN'].includes(l),
          ),
        ),
      });
    } catch {
      say('未确认保存，请重新读取。');
    } finally {
      lock(false);
    }
  }
  return (
    <div className="min-w-0 space-y-3 break-words sm:col-span-2">
      <details>
        <summary className="cursor-pointer">扩展语言 · 邮件翻译原文</summary>
        <p>
          与目标语言的来源一致。只填模板，不含收件人资料。必须保留{' '}
          {
            '{{title}} {{code}} {{amount}} {{currency}} {{date}} {{unsubscribe}}'
          }
          ；退订入口由投递端添加。
        </p>
        {data && (
          <form
            key={source.revision}
            className="space-y-2"
            onSubmit={e => {
              e.preventDefault();
              void save(e.currentTarget);
            }}
          >
            <label>
              原文语言
              <select name="locale" defaultValue={source.locale}>
                <option>en-US</option>
                <option>zh-CN</option>
              </select>
            </label>
            <label className="block max-w-md">
              模板主题
              <Input name="subject" defaultValue={source.subject} />
            </label>
            <label className="block">
              模板正文
              <textarea
                name="body"
                className="block w-full rounded border p-2"
                defaultValue={source.body}
              />
            </label>
            <Button type="submit" disabled={busy}>
              保存翻译原文
            </Button>
          </form>
        )}
      </details>
      <p role="status">{message}</p>
      {data && (
        <MerchTranslations group="邮件" root={couponId} key={source.revision} />
      )}
      <Button
        variant="outline"
        type="button"
        disabled={busy}
        onClick={() => refresh(i => i + 1)}
      >
        刷新已发布模板
      </Button>
      {Object.keys(edition.templates)
        .filter(l => !['zh-CN', 'en-US'].includes(l) && !data?.published[l])
        .map(l => (
          <Button
            key={l}
            type="button"
            variant="outline"
            onClick={() => {
              const templates = { ...edition.templates };
              delete templates[l];
              change({ ...edition, templates });
            }}
          >
            移除不可用的 {l} 模板
          </Button>
        ))}
      {Object.entries(data?.published ?? {}).map(([l, copy]) => (
        <label className="block" key={l}>
          <input
            type="checkbox"
            checked={
              edition.templates[l]?.subject === copy.subject &&
              edition.templates[l]?.body === copy.body
            }
            onChange={e => {
              const templates = { ...edition.templates };
              if (e.target.checked) templates[l] = copy;
              else delete templates[l];
              change({ ...edition, templates });
            }}
          />{' '}
          {l} · {copy.subject}
        </label>
      ))}
    </div>
  );
}
