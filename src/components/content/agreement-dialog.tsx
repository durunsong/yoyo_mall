'use client';

import { useState, type ReactElement } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Agreement } from '@/lib/agreements';
import type { Locale } from '@/lib/i18n/locale';

export function AgreementBody({
  body,
  locale,
}: {
  body: string;
  locale: Locale;
}) {
  const [pages, setPages] = useState(false);
  const zh = locale === 'zh-CN';
  if (!body.startsWith('<article>'))
    return (
      <p
        lang={locale}
        className="leading-7 [overflow-wrap:anywhere] whitespace-pre-line"
      >
        {body}
      </p>
    );
  const dual =
    body.startsWith('<article><section>') &&
    body.includes('</section><figure><img alt="Page ');
  return (
    <div lang={locale} className="min-w-0 space-y-3">
      {dual && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setPages(!pages)}
        >
          {pages
            ? zh
              ? '切换到阅读版'
              : 'Read as text'
            : zh
              ? '查看分页版'
              : 'View pages'}
        </Button>
      )}
      {/* Only render the allowlisted markup returned by the preview or publication API. */}
      <div
        className={
          'space-y-3 leading-7 [overflow-wrap:anywhere] [&_:is(h1,h2,h3,h4,h5,h6)]:font-semibold [&_article>*+*]:mt-3 [&_figure]:space-y-3 [&_h1]:text-xl [&_h2]:text-lg [&_img]:max-w-full [&_ol]:list-decimal [&_ol]:pl-6 [&_pre]:whitespace-pre-wrap [&_section>p+p]:mt-2 [&_table]:block [&_table]:overflow-auto [&_td]:border [&_td]:p-2 [&_th]:border [&_th]:p-2 [&_ul]:list-disc [&_ul]:pl-6 ' +
          (dual ? (pages ? '[&_section]:hidden' : '[&_figure]:hidden') : '')
        }
        dangerouslySetInnerHTML={{ __html: body }}
      />
    </div>
  );
}

export function AgreementDialog({
  title,
  body,
  locale,
  children,
}: Agreement & { locale: Locale; children: ReactElement }) {
  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent
        className="max-w-2xl grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] overflow-hidden"
        aria-describedby={undefined}
      >
        <DialogTitle lang={locale}>{title}</DialogTitle>
        <div
          tabIndex={0}
          className="overflow-y-auto overscroll-contain rounded-sm px-1 py-1 text-[15px] focus-visible:outline-offset-2"
        >
          <AgreementBody body={body} locale={locale} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
