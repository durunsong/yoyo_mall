'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  directory,
  describeStore,
  languageEntries,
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
    const next = [...entries, { code: code.trim(), state: 'draft' as const }];
    if (!languageEntries.safeParse(next).success)
      return setError('请输入规范的语言代码，例如 fr-FR。');
    if (entries.some(e => legacyLocale(e.code) === legacyLocale(code.trim())))
      return setError('该语言已存在。');
    onChange(next, preferred);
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
        仅已发布的语言出现在商城。更换默认语言后才能停用原默认项。当前支持简体中文与
        English，其他语言可保存为草稿。
      </p>
      {entries.map(({ code, state, description, siteName }, index) => (
        <fieldset
          key={code}
          className="min-w-0 space-y-3 rounded-lg border px-4 pb-4"
        >
          <legend className="px-1 text-sm font-medium">{code}</legend>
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
          <label className="grid max-w-md gap-1 text-sm">
            {code} 站点名称
            <Input value={siteName ?? ''} maxLength={100} placeholder="未配置时使用默认译名或品牌原名" onChange={e => patch(index, { siteName: e.target.value })} />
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
        </fieldset>
      ))}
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
