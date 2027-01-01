import { Fragment, useEffect, useId, useState } from 'react';
import { AgreementDialog } from '@/components/content/agreement-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { useStaticTranslations, type Locale } from '@/hooks/use-i18n';
import type { Agreement } from '@/lib/agreements';

export function useAgreements(enabled: boolean, locale: Locale) {
  const [attempt, reload] = useState(0);
  const [snapshot, setSnapshot] = useState<{
    locale: Locale;
    items: Agreement[] | null;
  }>();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 15000);
    fetch('/api/registration-agreements?locale=' + locale, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async response => {
        if (!response.ok) throw new Error();
        const items: Agreement[] = await response.json();
        if (
          !Array.isArray(items) ||
          items.length !== 2 ||
          items.some(item => !item.title || !item.body)
        )
          throw new Error();
        if (active) setSnapshot({ locale, items });
      })
      .catch(() => {
        if (active) setSnapshot({ locale, items: null });
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
      setSnapshot(undefined);
    };
  }, [enabled, locale, attempt]);
  return {
    items: enabled && snapshot?.locale === locale ? snapshot.items : undefined,
    retry: () => reload(n => n + 1),
  };
}

export function RegistrationAgreements({
  items,
  retry,
  checked,
  invalid,
  onChange,
}: ReturnType<typeof useAgreements> & {
  checked: boolean;
  invalid: boolean;
  onChange: (value: boolean) => void;
}) {
  const { t, locale } = useStaticTranslations('auth');
  const id = useId();
  if (items === undefined)
    return (
      <p role="status" className="text-muted-foreground text-sm">
        {t('loading')}
      </p>
    );
  if (!items)
    return (
      <p role="alert" className="text-sm">
        {locale === 'zh-CN'
          ? '暂时无法加载注册协议，请稍后重试。'
          : locale === 'ja-JP'
            ? '規約を読み込めませんでした。'
            : 'Registration agreements are temporarily unavailable.'}{' '}
        <button
          className="font-medium underline underline-offset-4"
          type="button"
          onClick={retry}
        >
          {locale === 'zh-CN'
            ? '重试'
            : locale === 'ja-JP'
              ? '再試行'
              : 'Try again'}
        </button>
      </p>
    );
  const zh = locale === 'zh-CN';
  return (
    <div className="space-y-1 text-sm">
      <div className="flex items-start gap-2">
        <Checkbox
          id={id}
          className="mt-1"
          checked={checked}
          aria-labelledby={id + '-text'}
          aria-invalid={invalid}
          aria-describedby={invalid ? id + '-error' : undefined}
          onCheckedChange={value => onChange(value === true)}
        />
        <div
          id={id + '-text'}
          className="min-w-0 leading-6 [overflow-wrap:anywhere]"
        >
          <label className="cursor-pointer" htmlFor={id}>
            {t('termsAndConditions')}
          </label>
          {!zh && ' '}
          {items.map(({ title, body }, index) => (
            <Fragment key={index}>
              {index > 0 && (zh ? '和' : locale === 'en-US' ? ' and ' : ' · ')}
              <AgreementDialog title={title} body={body} locale={locale}>
                <button
                  type="button"
                  aria-label={title}
                  className="inline max-w-full text-left font-medium underline decoration-current/50 underline-offset-4 hover:decoration-current focus-visible:outline-2"
                >
                  {zh ? '《' + title + '》' : title}
                </button>
              </AgreementDialog>
            </Fragment>
          ))}
        </div>
      </div>
      {invalid && (
        <p id={id + '-error'} role="alert" className="text-destructive ml-6">
          {t('termsRequired')}
        </p>
      )}
    </div>
  );
}
