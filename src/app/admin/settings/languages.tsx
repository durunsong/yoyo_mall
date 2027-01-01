'use client';

import { LanguagePack } from './language-pack';
import { isLocale } from '@/lib/i18n/locale';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  directory,
  describeStore,
  languageEntries,
  localeCode,
  legacyLocale,
  type Entry,
} from '@/lib/i18n/publication';

interface Props {
  entries: Entry[];
  preferred: string;
  original: string;
  onChange: (entries: Entry[], preferred: string) => void;
}

export function Languages({ entries, preferred, original, onChange }: Props) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const report = describeStore(directory(entries, preferred), original);
  function patch(index: number, values: Partial<Entry>) {
    onChange(
      entries.map((entry, i) =>
        i === index ? { ...entry, ...values } : entry,
      ),
      preferred,
    );
  }
  function move(index: number, delta: number) {
    const next = entries.slice();
    next.splice(index + delta, 0, ...next.splice(index, 1));
    onChange(next, preferred);
  }
  function add() {
    const next = [
      ...entries,
      { code: code.trim(), state: 'draft' as const, autoTranslate: false },
    ];
    const parsed = languageEntries.safeParse(next);
    if (!parsed.success) return setError('请输入规范的语言代码，例如 fr-FR。');
    if (entries.some(e => legacyLocale(e.code) === legacyLocale(code.trim())))
      return setError('该语言已存在。');
    onChange(parsed.data, preferred);
    setCode('');
    setError('');
  }
  return (
    <section
      className="space-y-4 border-t pt-5"
      aria-labelledby="language-heading"
    >
      <h2 id="language-heading" className="text-lg font-semibold">
        国际化管理
      </h2>
      <p className="text-muted-foreground text-sm">
        商城语言设置不影响后台，管理后台始终使用简体中文。勾选自动翻译即可提前准备草稿。语言包就绪并发布后，顾客才能选择该语言。停用默认语言前请先更换默认项。
      </p>
      {entries.map(
        (
          {
            code,
            state,
            description,
            siteName,
            displayName,
            source,
            fallback,
            autoTranslate,
          },
          index,
        ) => (
          <fieldset
            key={code}
            className="min-w-0 space-y-3 rounded-lg border px-4 pb-4"
          >
            <legend className="px-1 text-sm font-medium">{code}</legend>
            {!localeCode.safeParse(code).success && (
              <p role="alert" className="text-sm">
                旧语言代码无效，需移出目录后重新登记。已有译文不会被删除。
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    onChange(
                      entries.filter(e => e.code !== code),
                      preferred,
                    )
                  }
                >
                  移出 {code}
                </Button>
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  aria-label={`${code} 默认语言`}
                  type="radio"
                  name="defaultLanguage"
                  checked={preferred === code}
                  disabled={state !== 'published'}
                  onChange={() => onChange(entries, code)}
                />
                默认语言
              </label>
              <select
                aria-label={`${code} 发布状态`}
                className="bg-background h-9 rounded-md border px-2 text-sm"
                value={state}
                disabled={preferred === code}
                onChange={e =>
                  patch(index, { state: e.target.value as Entry['state'] })
                }
              >
                <option value="draft">草稿</option>
                <option value="published">已发布</option>
                <option value="disabled">已停用</option>
              </select>
              <div className="flex gap-2 sm:ml-auto">
                {([-1, 1] as const).map(delta => {
                  const label = delta < 0 ? '上移' : '下移';
                  return (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      key={delta}
                      aria-label={`${label} ${code}`}
                      disabled={!entries[index + delta]}
                      onClick={() => move(index, delta)}
                    >
                      {label}
                    </Button>
                  );
                })}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="grid gap-1 text-sm">
                {code} 显示名称
                <Input
                  value={displayName ?? ''}
                  maxLength={64}
                  placeholder={code}
                  onChange={e =>
                    patch(index, { displayName: e.target.value || undefined })
                  }
                />
              </label>
              {(['source', 'fallback'] as const).map(field => (
                <label key={field} className="grid gap-1 text-sm">
                  {code} {field === 'source' ? '来源语' : '回退语'}
                  <select
                    className="bg-background h-9 rounded-md border px-2"
                    value={(field === 'source' ? source : fallback) ?? ''}
                    onChange={e =>
                      patch(index, { [field]: e.target.value || undefined })
                    }
                  >
                    <option value="">
                      {field === 'source' ? '按内容原语' : '默认语言'}
                    </option>
                    {entries
                      .filter(entry => entry.code !== code)
                      .map(entry => (
                        <option key={entry.code} value={entry.code}>
                          {entry.code}
                        </option>
                      ))}
                  </select>
                </label>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={autoTranslate ?? state === 'published'}
                disabled={state === 'disabled'}
                onChange={e =>
                  patch(index, { autoTranslate: e.target.checked })
                }
              />
              {code} 自动翻译
            </label>
            <label className="grid max-w-md gap-1 text-sm">
              {code} 站点名称
              <Input
                value={siteName ?? ''}
                maxLength={100}
                placeholder="未配置时使用默认译名或品牌原名"
                onChange={e => patch(index, { siteName: e.target.value })}
              />
            </label>
            <label className="grid max-w-2xl gap-1 text-sm">
              {code} 站点描述
              <Input
                value={description ?? ''}
                maxLength={500}
                placeholder="留空时依次使用默认译文、原文"
                onChange={e => patch(index, { description: e.target.value })}
              />
            </label>
          {source && state !== 'disabled' && <div className="flex flex-wrap gap-3 text-sm">
            {['product', 'category','search','merch','service','marketing','notice'].map(kind => <a className="underline" key={kind} href={`/admin/translations?backfill=${encodeURIComponent(code)}&kind=${kind}`}>{code} 历史补译 · {kind==='notice'?'订单通知':kind==='marketing'?'活动与邮件':kind==='service'?'导航与服务':kind==='merch'?'装修与公告':kind==='search'?'搜索配置':kind === 'product' ? '在售商品' : '启用分类'}</a>)}
          </div>}
          {!isLocale(code) && state !== 'disabled' && <LanguagePack code={code} />}
          </fieldset>
        ),
      )}
      <div className="flex flex-wrap gap-2">
        <Input
          className="w-40"
          aria-label="新语言代码"
          placeholder="例如 fr-FR"
          value={code}
          onChange={e => setCode(e.target.value)}
        />
        <Button type="button" variant="outline" onClick={add}>
          添加草稿
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      <div role="status" className="text-muted-foreground text-sm">
        <p>缺译 {report.missing.length} 项</p>
        {report.missing.map(row => (
          <p key={row.target}>
            {row.target} →{' '}
            {row.language ?? (row.value ? '原文（语种待确认）' : '隐藏')}
          </p>
        ))}
      </div>
    </section>
  );
}
