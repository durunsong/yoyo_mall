'use client';
import { QuerySkeleton } from '@/components/ui/skeleton';

import { AdminEmptyState } from '@/components/admin/empty-state';
import { useState } from 'react';
import { useI18n } from '@/hooks/use-i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Entry = {
  operator: string;
  action: string;
  objectId: string;
  version: string | null;
  result: string;
  reason: string | null;
  createdAt: string;
};
export function AuditPanel() {
  const { locale } = useI18n();
  const zh = locale === 'zh-CN';
  const [events, setEvents] = useState<Entry[]>();
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle');
  return (
    <details className="rounded-lg border bg-white p-4">
      <summary className="cursor-pointer font-medium">
        {zh ? '操作审计' : 'Operation history'}
      </summary>
      <form
        className="my-4 grid max-w-4xl items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
        onSubmit={async e => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const params = new URLSearchParams({
            objectId: String(form.get('objectId')),
            operator: String(form.get('operator')),
          });
          setEvents(undefined);
          setState('loading');
          try {
            const response = await fetch('/api/admin/audit?' + params, {
              cache: 'no-store',
            });
            if (!response.ok) throw Error();
            setEvents((await response.json()).events);
            setState('idle');
          } catch {
            setState('failed');
          }
        }}
      >
        <label>
          {zh ? '对象 ID' : 'Object ID'}
          <Input name="objectId" placeholder="CNY/USD" />
        </label>
        <label>
          {zh ? '操作人 ID' : 'Operator ID'}
          <Input name="operator" />
        </label>
        <Button disabled={state === 'loading'} type="submit">
          {zh ? '查询记录' : 'Find events'}
        </Button>
      </form>
      {state === 'loading' && <QuerySkeleton />}
      {state === 'failed' && (
        <p role="alert">
          {zh ? '查询失败，请检查权限或重试。' : 'Check access and retry.'}
        </p>
      )}
      {events?.length === 0 ? (
        <AdminEmptyState
          compact
          title={zh ? '没有匹配的操作记录' : 'No matching events'}
          description={
            zh
              ? '请检查对象和操作人 ID，或留空后重新查询。'
              : 'Check the object and operator IDs or leave them blank and search again.'
          }
        />
      ) : (
        events && (
          <p role="status" className="text-sm text-gray-600">
            {zh
              ? `最近 100 条内匹配 ${events.length} 条`
              : `${events.length} matching events (latest 100)`}
          </p>
        )
      )}
      <ol className="max-h-96 divide-y overflow-y-auto text-sm">
        {events?.map((e, i) => (
          <li className="grid gap-1 py-3 break-all md:grid-cols-2" key={i}>
            <strong>
              {e.action} · {e.result} {e.reason}
            </strong>
            <time dateTime={e.createdAt}>
              {new Date(e.createdAt).toLocaleString(locale)}
            </time>
            <span>
              {zh ? '对象' : 'Object'}: {e.objectId}
            </span>
            <span>
              {zh ? '操作人' : 'Operator'}: {e.operator}
            </span>
            {e.version && (
              <span className="md:col-span-2">
                {zh ? '版本 / 操作号' : 'Version / operation'}: {e.version}
              </span>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}
