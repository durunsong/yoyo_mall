'use client';

import { AgreementBody } from './agreement-dialog';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';

import { ArrowRight, Mail, Phone } from 'lucide-react';
import Link from 'next/link';
import {
  useFooterConfig,
  useServiceNavigation,
} from '@/hooks/use-footer-config';
import { useStaticTranslations, type Locale } from '@/hooks/use-i18n';
import type { StoreInfoSlug } from '@/lib/navigation/support';
import { Button } from '@/components/ui/button';
export type { StoreInfoSlug } from '@/lib/navigation/support';
function ServiceDetails({
  slug,
  locale,
}: {
  slug: StoreInfoSlug;
  locale: Locale;
}) {
  const { data, failed, retry } = useFooterConfig();
  const zh = locale === 'zh-CN';
  const ja = locale === 'ja-JP';
  if (failed)
    return (
      <div role="alert">
        <p>
          {zh ? '服务信息加载失败。' : ja ? 'サービス情報を読み込めませんでした。' : 'Could not load service information.'}
        </p>
        <Button className="mt-4" onClick={retry}>
          {zh ? '重试' : ja ? '再試行' : 'Try again'}
        </Button>
      </div>
    );
  if (!data) return (
    <LoadingRegion className="space-y-3 py-1.5">
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-4 w-1/2" />
    </LoadingRegion>
  );
  if (slug === 'contact')
    return data.contacts?.length ? (
      <ul className="divide-y">
        {data.contacts.map(({ id, type, value }) => {
          const href =
            type === 'email'
              ? `mailto:${value}`
              : type === 'phone'
                ? `tel:${value.replace(/[^+\d]/g, '')}`
                : null;
          const Icon = type === 'email' ? Mail : Phone;
          return (
            <li key={id}>
              {href ? (
                <a className="record-link justify-start" href={href}>
                  <Icon
                    aria-hidden="true"
                    className="text-muted-foreground size-4 shrink-0"
                  />
                  {value}
                </a>
              ) : (
                <span className="block px-3 py-2.5">{value}</span>
              )}
            </li>
          );
        })}
      </ul>
    ) : (
      <p>
        {zh
          ? '暂无经核实的联系方式。'
          : ja
            ? '確認済みの連絡先はまだありません。'
            : 'No verified contact details are available.'}
      </p>
    );
  const paragraphs = data.policies?.[locale]?.[slug];
  if (slug === 'help' && !paragraphs?.length) return null;
  return paragraphs?.length ? (
    paragraphs.map((text, index) =>
      slug === 'privacy' || slug === 'terms' ? (
        <AgreementBody key={index} body={text} locale={locale} />
      ) : (
        <p className="whitespace-pre-line" key={index}>
          {text}
        </p>
      ),
    )
  ) : (
    <p>
      {zh ? '暂无中文版本。' : ja ? 'この言語の情報はまだありません。' : 'This information is not available in English.'}
    </p>
  );
}
export function StoreInfoPage({ slug }: { slug: StoreInfoSlug }) {
  const { locale } = useStaticTranslations('layout');
  const { title, items } = useServiceNavigation(locale);
  const zh = locale === 'zh-CN';
  const ja = locale === 'ja-JP';
  return (
    <article className="mx-auto max-w-3xl px-5 py-12 [overflow-wrap:anywhere]">
      <h1 className="mb-6 text-3xl font-semibold tracking-tight">
        {title(slug)}
      </h1>
      {slug === 'support' ? (
        <p className="mb-6 leading-7 text-muted-foreground">
          {zh
            ? '这里汇总配送、退换货、联系方式和购物须知。下单前可先查看对应说明，订单进度以账户中的订单记录为准。'
            : ja
              ? '配送、返品、連絡先、注文案内をまとめています。購入前に該当する説明を確認し、注文の進捗は注文記録で確認してください。'
              : 'This page collects shipping, returns, contact details, and order guidance. Check the matching note before you buy; order progress stays on the order record.'}
        </p>
      ) : (
        <div className="space-y-4 leading-7">
          <ServiceDetails slug={slug} locale={locale} />
        </div>
      )}
      <nav
        className="mt-8 grid divide-y border-t"
        aria-label={title('support')}
      >
        {items
          .filter(link => link.href !== `/${slug}`)
          .map(link => (
            <Link className="record-link" key={link.href} href={link.href}>
              {link.name}
              <ArrowRight
                aria-hidden="true"
                className="text-muted-foreground size-4 shrink-0"
              />
            </Link>
          ))}
        <Link className="record-link text-muted-foreground" href="/products">
          {zh ? '返回商品列表' : ja ? '商品一覧に戻る' : 'Back to products'}
        </Link>
      </nav>
    </article>
  );
}
