'use client';

import { useContext, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { StorefrontContext } from '@/hooks/use-i18n';
import { Button } from '@/components/ui/button';

export function AdminReadError({
  title,
  retry,
  children,
}: {
  title: [string, string];
  retry?: () => void;
  children?: ReactNode;
}) {
  const zh = useContext(StorefrontContext).locale === 'zh-CN';
  return (
    <div
      role="alert"
      className="bg-card flex flex-wrap items-center gap-3 rounded-lg border p-4"
    >
      <div className="flex min-w-0 flex-1 basis-56 items-start gap-3">
        <AlertTriangle
          aria-hidden
          className="text-destructive mt-0.5 size-5 shrink-0"
        />
        <p className="font-medium wrap-anywhere">{title[zh ? 0 : 1]}</p>
      </div>
      {retry && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => retry()}
        >
          <RefreshCw aria-hidden className="size-4" />
          {zh ? '重新加载' : 'Retry'}
        </Button>
      )}
      {children}
    </div>
  );
}
