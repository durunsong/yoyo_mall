'use client';

import Link from 'next/link';
import { useContext } from 'react';
import { AdminReadError } from '@/components/admin/read-error';
import { StorefrontContext } from '@/hooks/use-i18n';

export default function AdminError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const zh = useContext(StorefrontContext).locale === 'zh-CN';
  return (
    <AdminReadError
      title={['当前页面显示异常', 'This page could not be displayed']}
      retry={retry}
    >
      <Link
        className="text-sm underline underline-offset-4"
        href="/admin/dashboard"
      >
        {zh ? '返回工作台' : 'Back to dashboard'}
      </Link>
    </AdminReadError>
  );
}
