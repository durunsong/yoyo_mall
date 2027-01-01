'use client';
import { useAdminRemoval } from '@/components/admin/removal';
import { ResourceTranslations } from '../translations/resource-translations';
import { usePageRead } from '@/components/admin/page-refresh';
import { FormFields } from '@/components/admin/admin-skeleton';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';

import { useSearchParams } from 'next/navigation';
import { publicTerm } from '@/lib/products/search-outcomes';
import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  configSchema,
  type PromptConfig,
  type PromptItem,
} from '@/lib/products/prompts';

type Target = { id: string; name: string; sku?: string; slug?: string };
type Editor = {
  countries: string[];
  languages?: string[];
  revision: number;
  config: PromptConfig;
  targets: Record<'category' | 'product', Target[]>;
};
const endpoint = '/api/admin/search-prompts';
const languages = [
  ['zh', '中文', 'zhAliases'],
  ['en', '英文', 'enAliases'],
] as const;
const selectClass =
  'shop-field flex items-center justify-between h-10 w-full min-w-0 px-3';

export function SearchPrompts() {
  const params = useSearchParams();
  const alias = publicTerm(params?.get('alias') ?? '');
  const [data, setData] = useState<Editor>();
  const [dirty, onDirty] = useState(false);
  const [changed, mark] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const track = usePageRead();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const read = fetch(endpoint, { cache: 'no-store', signal })
      .then(async res => {
        const result = await res.json();
        if (signal.aborted) return;
        if (res.ok) {
          setError('');
          setData(result);
        } else setError(result.error || '搜索配置加载失败。');
      })
      .catch(() => {
        if (!signal.aborted) setError('搜索配置加载失败。');
      });
    track(read);
    return () => controller.abort();
  }, [attempt, track]);
  const promptIds = data?.config.items.map((item, i) => item.id ?? String(i)) ?? [];
  const removal = useAdminRemoval(promptIds, {
    name: '热搜项',
    disabled: saving,
    onRemoved: ids => {
      if (data) patch({ items: data.config.items.filter((_, i) => !ids.includes(promptIds[i])) });
    },
  });

  if (!data)
    return error ? (
      <div role="alert">
        {error}
        <Button
          variant="outline"
          onClick={() => {
            setError('');
            setAttempt(n => n + 1);
          }}
        >
          重试
        </Button>
      </div>
    ) : (
      <div id="search-prompts" className="mt-6">
        <LoadingRegion>
          <Card className="space-y-4 p-5">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-5 w-28" />
            <FormFields
              count={2}
              className="grid max-w-4xl gap-4 md:grid-cols-2"
            />
          </Card>
        </LoadingRegion>
      </div>
    );
  const { config, revision, targets, countries = [] } = data;
  function patch(change: Partial<PromptConfig>) {
    setMessage('');
    setError('');
    mark(true);
    setData({
      ...data!,
      revision,
      targets,
      countries,
      config: { ...config, ...change },
    });
  }
  function edit(index: number, change: Partial<PromptItem>) {
    patch({
      items: config.items.map((item, i) =>
        index === i ? { ...item, ...change } : item,
      ),
    });
  }
  function add(fromReport = false) {
    const country = params?.get('market');
    const term = fromReport ? (alias ?? '') : '';
    const zh = params?.get('language') === 'zh-CN';
    patch({
      items: [
        ...config.items,
        {
          kind: 'keyword',
          target: '',
          order: config.items.length + 1,
          enabled: true,
          zh: '',
          en: '',
          country:
            fromReport && country && countries.includes(country)
              ? country
              : undefined,
          zhAliases: zh ? term : '',
          enAliases: zh ? '' : term,
        },
      ],
    });
  }
  async function save() {
    setMessage('');
    setError('');
    if (!configSchema.safeParse(config).success)
      return setError(
        '每项需填写目标和至少一种名称。排序为 0 至 9999 的整数，启用项的别名不能重复。',
      );
    setSaving(true);
    try {
      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision, config }),
      });
      const result = await res.json();
      if (!res.ok) return setError(result.error);
      mark(false);
      setData({ ...data, ...result, targets, countries });
      setMessage('搜索配置已保存');
    } catch {
      setError('保存失败，请检查网络后重试。');
    } finally {
      setSaving(false);
    }
  }
  return (
    <Card id="search-prompts" className="mt-6 p-5">
      {alias && (
        <div className="flex flex-wrap items-center gap-3">
          <span>
            {alias} · {params?.get('market')} · {params?.get('language')}
          </span>
          <Button
            type="button"
            disabled={saving || dirty || config.items.length >= 30}
            onClick={() => add(true)}
          >
            带入同义词
          </Button>
          <a
            className="underline"
            href={`/products?search=${encodeURIComponent(alias)}`}
          >
            重新搜索
          </a>
        </div>
      )}
      <h2 className="text-lg font-semibold">搜索提示与热搜</h2>
      <p className="text-muted-foreground mt-1 mb-4 text-sm">
        顶栏和商品列表共用。提示留空时使用默认文案，缺少名称的语言不显示该项。
      </p>
      <fieldset
        disabled={saving || dirty}
        className="max-w-4xl min-w-0 space-y-5 text-sm"
      >
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={!!config.suggestions}
            onChange={e => patch({ suggestions: e.target.checked })}
          />
          启用搜索联想
        </label>
        <div className="grid gap-4 md:grid-cols-2">
          {languages.map(([key, label]) => (
            <label key={key}>
              {label}搜索提示
              <Input
                maxLength={80}
                value={config[key]}
                onChange={e => patch({ [key]: e.target.value })}
              />
            </label>
          ))}
        </div>
        {removal.bar}
        {config.items.map((item, i) => {
          const options = item.kind === 'keyword' ? [] : targets[item.kind];
          const invalid =
            item.kind !== 'keyword' &&
            item.target &&
            !options.some(t => t.id === item.target);
          return (
            <fieldset key={i} className="min-w-0 space-y-3 border-t pt-3">
              <legend className="pr-3 font-medium">{removal.box(promptIds[i], item.zh || item.en || String(i + 1))} 热搜项 {i + 1}</legend>
              <div className="flex flex-wrap items-center gap-4">
                <label>
                  投放市场
                  <select
                    className={selectClass}
                    value={item.country ?? ''}
                    onChange={e =>
                      edit(i, { country: e.target.value || undefined })
                    }
                  >
                    <option value="">全部市场</option>
                    {countries.map(code => (
                      <option key={code}>{code}</option>
                    ))}
                    {item.country && !countries.includes(item.country) && (
                      <option value={item.country}>
                        {item.country}（不可用）
                      </option>
                    )}
                  </select>
                </label>
                {item.kind !== 'keyword' && (
                  <label>
                    <input
                      type="checkbox"
                      checked={!!item.recommend}
                      onChange={e => edit(i, { recommend: e.target.checked })}
                    />{' '}
                    仅在零结果时推荐
                  </label>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)_6rem_auto_auto] sm:items-end">
                <label>
                  目标类型
                  <select
                    className={selectClass}
                    value={item.kind}
                    onChange={e =>
                      edit(i, {
                        kind: e.target.value as PromptItem['kind'],
                        recommend: false,
                        target: '',
                      })
                    }
                  >
                    <option value="keyword">关键词</option>
                    <option value="category">分类</option>
                    <option value="product">商品</option>
                  </select>
                </label>
                {item.kind === 'keyword' ? (
                  <label>
                    查询词
                    <Input
                      maxLength={128}
                      value={item.target}
                      onChange={e => edit(i, { target: e.target.value })}
                    />
                  </label>
                ) : (
                  <label className="min-w-0">
                    选择目标
                    <select
                      className={selectClass}
                      value={item.target}
                      onChange={e => edit(i, { target: e.target.value })}
                    >
                      <option value="">请选择</option>
                      {invalid && (
                        <option value={item.target}>目标已失效</option>
                      )}
                      {options.map(t => (
                        <option key={t.id} value={t.id}>
                          {t.name} · {t.sku || t.slug}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  排序
                  <Input
                    type="number"
                    min={0}
                    max={9999}
                    value={item.order}
                    onChange={e => edit(i, { order: Number(e.target.value) })}
                  />
                </label>
                <label className="flex h-10 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    onChange={e => edit(i, { enabled: e.target.checked })}
                  />
                  启用
                </label>
                <Button
                  variant="ghost"
                  onClick={() =>
                    patch({ items: config.items.filter((_, n) => i !== n) })
                  }
                >
                  删除
                </Button>
              </div>
              {languages.map(([key, label, alias]) => (
                <div key={key} className="grid gap-3 sm:grid-cols-2">
                  <label>
                    {label}名称
                    <Input
                      maxLength={80}
                      value={item[key]}
                      onChange={e => edit(i, { [key]: e.target.value })}
                    />
                  </label>
                  <label>
                    {label}别名
                    <Input
                      maxLength={256}
                      placeholder="多个别名用逗号分隔"
                      value={item[alias]}
                      onChange={e => edit(i, { [alias]: e.target.value })}
                    />
                  </label>
                </div>
              ))}
              {invalid && (
                <p className="text-destructive">目标已失效，请更换或停用。</p>
              )}
              {languages
                .filter(([key]) => !item[key].trim())
                .map(([key, label]) => (
                  <p key={key}>缺少{label}名称</p>
                ))}
            </fieldset>
          );
        })}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            disabled={config.items.length >= 30}
            onClick={() => add()}
          >
            添加热搜
          </Button>
          <Button disabled={dirty} onClick={save}>
            {saving ? '正在保存…' : '保存搜索配置'}
          </Button>
          <span role="status">{message}</span>
        </div>
        {error && (
          <p className="text-destructive" role="alert">
            {error}
          </p>
        )}
      </fieldset>
      <ResourceTranslations
        languages={data.languages ?? []}
        dirty={dirty}
        onDirty={onDirty}
        revision={revision}
        disabled={changed || saving}
      />
    </Card>
  );
}
