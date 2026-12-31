'use client';

import { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { StorefrontImage } from '@/components/ui/storefront-image';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  copyFor,
  labels,
  fields,
  safeHomeUrl,
  type Translations,
  type CopyKey,
} from '@/lib/i18n/campaign';
import type { Locale } from '@/lib/i18n/locale';
import { toast } from 'sonner';

type Original = Partial<Record<CopyKey, string | null>>;
export function CampaignFields({
  keys,
  original,
  translations,
  onChange,
  fallback,
}: {
  keys: readonly CopyKey[];
  original: Original;
  translations: Translations;
  onChange: (copy: Translations) => void;
  fallback: Locale;
}) {
  const [locale, setLocale] = useState<Locale>('zh-CN');
  const lang = locale === 'en-US' ? '英文' : '中文';
  const preview = { ...original, ...copyFor(translations, locale, fallback) };
  const image = safeHomeUrl(preview.imageUrl);
  return (
    <fieldset className="min-w-0 space-y-4 border-t pt-4">
      <legend className="pr-2 text-sm font-medium">多语言内容</legend>
      <Tabs
        value={locale}
        onValueChange={value =>
          setLocale(value === 'en-US' ? 'en-US' : 'zh-CN')
        }
      >
        <TabsList aria-label="多语言内容">
          <TabsTrigger value="zh-CN">中文</TabsTrigger>
          <TabsTrigger value="en-US">English</TabsTrigger>
        </TabsList>
        <TabsContent value={locale} className="mt-4 space-y-4">
          <p className="text-muted-foreground text-xs">
            留空时采用默认语言或原文。未配置图片时沿用原图。
          </p>
          {keys.map(key => {
            const Field =
              key === 'content' || key === 'description' ? Textarea : Input;
            return (
              <label key={key} className="block space-y-1.5 text-sm">
                <span>
                  {lang}
                  {labels[key]}
                </span>
                <Field
                  maxLength={1000}
                  value={translations[locale]?.[key] ?? ''}
                  onChange={event =>
                    onChange({
                      ...translations,
                      [locale]: {
                        ...translations[locale],
                        [key]: event.target.value,
                      },
                    })
                  }
                />
              </label>
            );
          })}
          <div
            aria-label={`${lang}预览`}
            role="region"
            className="bg-muted space-y-1 rounded-md p-3 text-sm [overflow-wrap:anywhere]"
          >
            <p className="text-muted-foreground text-xs">{lang}预览</p>
            {keys.includes('imageUrl') && image && (
              <div className="relative h-32">
                <StorefrontImage
                  src={image}
                  alt={preview.altText || preview.title || ''}
                  className="object-contain"
                  sizes="420px"
                />
              </div>
            )}
            {keys
              .filter(k => k !== 'imageUrl' && preview[k])
              .map(key => (
                <p key={key} className="whitespace-pre-line">
                  {preview[key]}
                </p>
              ))}
          </div>
        </TabsContent>
      </Tabs>
    </fieldset>
  );
}

type State = { translations: Translations; revision: number; fallback: Locale };
export function CampaignEditor({
  resource,
  title,
  original = {},
}: {
  resource: string;
  title: string;
  original?: Original;
}) {
  const [data, setData] = useState<State>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const kind = resource.split(':')[0] as
    | 'announcement'
    | 'banner'
    | 'detail'
    | 'brand';
  async function request(save: boolean) {
    setError('');
    setBusy(true);
    if (!save) setData(undefined);
    try {
      const url = '/api/admin/campaign-copy';
      const response =
        save && data
          ? await fetch(url, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                resource,
                revision: data.revision,
                translations: data.translations,
              }),
            })
          : await fetch(`${url}?resource=${encodeURIComponent(resource)}`, {
              cache: 'no-store',
            });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || '操作失败，请重试');
        return;
      }
      if (save) {
        toast.success('多语言内容已保存');
        setOpen(false);
      } else setData(result);
    } catch {
      setError('操作失败，请重试');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (busy) return;
        setOpen(next);
        if (next) void request(false);
      }}
    >
      <DialogTrigger asChild>
        <Button disabled={busy} variant="outline" type="button" size="sm">
          {title}翻译
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogTitle>{title}翻译</DialogTitle>
        <DialogDescription>
          保存后生效，不更改原始内容或启用状态。
        </DialogDescription>
        {data && (
          <CampaignFields
            keys={fields[kind]}
            fallback={data.fallback}
            original={original}
            translations={data.translations}
            onChange={translations => setData({ ...data, translations })}
          />
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <Button disabled={busy} onClick={() => request(!!data)}>
          {busy ? '处理中…' : data ? '保存翻译' : '重新加载'}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
