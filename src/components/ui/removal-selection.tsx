'use client';

import { useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger } from './dialog';
import { useStaticTranslations } from '@/hooks/use-i18n';

interface Options {
  scope?: string;
  disabled?: boolean;
  remove: (ids: string[]) => Promise<void> | void;
  labels: {
    all: string;
    action: string;
    description: (count: number) => string;
    cancel: string;
    confirm: string;
    error: string;
  };
}

export function useRemovalSelection(ids: string[], { scope, disabled, remove, labels }: Options) {
  const key = JSON.stringify([scope, ids]);
  const [selection, setSelection] = useState({ key, ids: [] as string[], open: false });
  const [busy, setBusy] = useState(false);
  // Never carry a confirmation or hidden selections into a different result set.
  if (selection.key !== key) setSelection({ key, ids: [], open: false });
  const eligible = new Set(ids);
  const selected = new Set(selection.ids);
  const count = selected.size;
  const locked = disabled || busy;
  const checkClass = 'size-4 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-40';

  function box(id: string, label: string) {
    return (
      <input
        type="checkbox" className={checkClass} aria-label={label}
        checked={selected.has(id)} disabled={locked || !eligible.has(id)}
        onChange={event => {
          const next = new Set(selected);
          if (event.target.checked) next.add(id);
          else next.delete(id);
          setSelection({ key, ids: [...next], open: false });
        }}
      />
    );
  }

  async function submit() {
    if (locked || !count || selection.key !== key) return;
    setBusy(true);
    try {
      await remove(ids.filter(id => selected.has(id)));
      setSelection(previous => previous.key === key ? { key, ids: [], open: false } : previous);
    } catch {
      toast.error(labels.error);
      setSelection(previous => ({ ...previous, open: false }));
    } finally {
      setBusy(false);
    }
  }

  const bar = ids.length > 0 && (
    <div className="my-2 flex flex-wrap items-center justify-between gap-x-2 rounded-xl border bg-muted/30 px-3 py-1 text-sm">
      <label className="flex min-h-9 cursor-pointer items-center gap-2">
        <input
          className={checkClass} type="checkbox" checked={count === ids.length}
          ref={input => { if (input) input.indeterminate = count > 0 && count < ids.length; }}
          disabled={locked}
          onChange={event => setSelection({ key, ids: event.target.checked ? ids : [], open: false })}
        />
        {labels.all}
      </label>
      <Dialog open={selection.open} onOpenChange={open => {
        if (!busy) setSelection({ ...selection, open });
      }}>
        <DialogTrigger asChild>
          <Button type="button" variant="ghost" size="sm" disabled={!count || locked}
            className="gap-1.5 px-2 text-destructive hover:bg-destructive/10 hover:text-destructive">
            <Trash2 aria-hidden className="size-4" />
            {labels.action} <span aria-live="polite">({count})</span>
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogTitle>{labels.action}</DialogTitle>
          <DialogDescription>{labels.description(count)}</DialogDescription>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy}
              onClick={() => setSelection({ ...selection, open: false })}>{labels.cancel}</Button>
            <Button type="button" variant="destructive" disabled={locked || !count} onClick={submit}>
              {busy && <Loader2 aria-hidden className="size-4 animate-spin" />}
              {labels.confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
  return { bar, box, busy, selected };
}

export function useShoppingRemoval(ids: string[], options: Omit<Options, 'labels'>) {
  const { t } = useStaticTranslations('common');
  const selection = useRemovalSelection(ids, {
    ...options,
    labels: {
      all: t('selectAllForRemoval'),
      action: t('removeSelected'),
      description: count => t('confirmRemoval', { count }),
      cancel: t('cancel'),
      confirm: t('confirm'),
      error: t('removalFailed'),
    },
  });
  return {
    ...selection,
    box: (id: string, name: string) => selection.box(id, t('selectNamed', { name })),
  };
}
