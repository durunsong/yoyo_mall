'use client';

import { useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import { AgreementDialog } from '@/components/content/agreement-dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { AgreementSlug } from '@/lib/agreements';
import { serviceTitle } from '@/lib/navigation/support';
import type { Locale } from '@/lib/i18n/locale';

type Props = {
  slug: AgreementSlug;
  locale: Locale;
  body: string;
  edit: (body: string) => void;
  setBusy: (busy: boolean) => void;
};

export function AgreementEditor({ slug, locale, body, edit, setBusy }: Props) {
  const [error, fail] = useState('');
  const [importing, setImporting] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const rich = body.startsWith('<article>');

  function change(value: string) {
    if (value.trimStart().startsWith('<article>'))
      return fail('请通过导入文档添加 HTML。');
    edit(value);
    fail('');
  }

  async function load(document: File) {
    setBusy(true);
    setImporting(true);
    fail('');
    try {
      const { importAgreement } = await import('./import-agreement');
      edit(await importAgreement(document));
    } catch (e) {
      fail(
        e instanceof Error && /[\u4e00-\u9fff]/.test(e.message)
          ? e.message
          : '导入失败，请检查文件格式、加密状态和文本编码。原内容已保留。',
      );
    } finally {
      setBusy(false);
      setImporting(false);
    }
  }

  return (
    <div className="min-w-0 space-y-3 text-sm">
      <p className="text-muted-foreground">
        支持 PDF、Word（.docx）、Markdown 和 HTML，每份最多 10 MB，转换后最多 3
        MB。仅保存转换后的正文，不保留原文件。发布前请核对排版和内容。
      </p>
      <input
        ref={file}
        type="file"
        hidden
        accept=".pdf,.docx,.md,.markdown,.html,.htm"
        onChange={event => {
          const selected = event.target.files?.[0];
          event.target.value = '';
          if (selected) void load(selected);
        }}
      />
      {!rich && (
        <label className="grid gap-1">
          {serviceTitle(slug, 'zh-CN')}
          <Textarea
            lang={locale}
            className="min-h-24"
            placeholder="输入正文或导入文档"
            value={body}
            onChange={event => change(event.target.value)}
          />
        </label>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => file.current?.click()}
        >
          <FileUp className="mr-2 size-4" />
          {importing ? '正在转换…' : rich ? '更换文档' : '导入文档'}
        </Button>
        <AgreementDialog
          title={serviceTitle(slug, locale)}
          body={body}
          locale={locale}
        >
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={!body.trim()}
          >
            预览
          </Button>
        </AgreementDialog>
        {rich && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              if (!confirm('转换为可编辑的纯文本会移除图片和排版，是否继续？'))
                return;
              const doc = new DOMParser().parseFromString(body, 'text/html');
              doc
                .querySelectorAll('p,li,h1,h2,h3,h4,tr,br')
                .forEach(el => el.after('\n'));
              const value = doc.body.textContent?.trim() ?? '';
              if (!value || value.startsWith('<article>'))
                return fail('无法提取可编辑文字，请更换文档。');
              change(value);
            }}
          >
            转为纯文本编辑
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
