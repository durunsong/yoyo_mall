'use client';

import { useRef, useState } from 'react';
import dayjs from 'dayjs';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

const format = 'YYYY-MM-DD';
const offsets: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

export function DatePicker({
  id,
  value,
  onChange,
}: {
  id: string;
  value?: string;
  onChange: (value: string) => void;
}) {
  const { locale, t } = useStaticTranslations();
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(() => dayjs());
  const trigger = useRef<HTMLButtonElement>(null);
  const active = useRef<HTMLButtonElement>(null);
  const selected = value?.split('T')[0] || '';
  const today = dayjs();
  const first = cursor.startOf('month');
  const year = Math.max(today.year(), cursor.year());
  const monthLabel = new Intl.DateTimeFormat(locale, { month: 'short' });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' });

  function choose(date: string) {
    onChange(date);
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <Popover
      open={open}
      onOpenChange={next => {
        if (next)
          setCursor(
            selected && dayjs(selected).isValid() ? dayjs(selected) : dayjs(),
          );
        setOpen(next);
      }}
    >
      <div className="relative">
        <PopoverTrigger asChild>
          <button
            id={id}
            ref={trigger}
            type="button"
            className="shop-field flex h-10 w-full items-center gap-2 px-3 text-sm tabular-nums"
          >
            <CalendarDays className="text-muted-foreground size-4" />
            {selected || (
              <span className="text-muted-foreground">
                {t('calendar.placeholder')}
              </span>
            )}
          </button>
        </PopoverTrigger>
        {selected && (
          <button
            type="button"
            aria-label={t('calendar.clear')}
            onClick={() => choose('')}
            className="text-muted-foreground hover:bg-muted hover:text-foreground absolute top-1 right-1 grid size-8 place-items-center rounded-md"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      <PopoverContent
        align="start"
        collisionPadding={8}
        aria-label={t('calendar.placeholder')}
        onOpenAutoFocus={event => {
          event.preventDefault();
          active.current?.focus();
        }}
        className="bg-popover text-popover-foreground max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-1rem)] overflow-auto p-3 text-sm"
      >
        <div className="flex items-center justify-between gap-1 border-b pb-3">
          <button
            type="button"
            aria-label={t('calendar.previous')}
            className="hover:bg-muted grid size-8 place-items-center rounded-md"
            onClick={() => setCursor(cursor.subtract(1, 'month'))}
          >
            <ChevronLeft className="size-4" />
          </button>
          <select
            aria-label={t('calendar.year')}
            className="calendar-part"
            value={cursor.year()}
            onChange={e => setCursor(cursor.year(Number(e.target.value)))}
          >
            {Array.from(
              { length: Math.max(121, year - cursor.year() + 1) },
              (_, i) => (
                <option key={i} value={year - i}>
                  {year - i}
                </option>
              ),
            )}
          </select>
          <select
            aria-label={t('calendar.month')}
            className="calendar-part"
            value={cursor.month()}
            onChange={e => setCursor(cursor.month(Number(e.target.value)))}
          >
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i} value={i}>
                {monthLabel.format(first.month(i).toDate())}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label={t('calendar.next')}
            className="hover:bg-muted grid size-8 place-items-center rounded-md"
            onClick={() => setCursor(cursor.add(1, 'month'))}
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
        <div className="mt-2 grid grid-cols-7 gap-y-1 text-center tabular-nums">
          {Array.from({ length: 7 }, (_, i) => (
            <span className="text-muted-foreground py-1 text-xs" key={i}>
              {weekday.format(first.day(i).toDate())}
            </span>
          ))}
          {Array.from({ length: first.daysInMonth() }, (_, i) => {
            const day = first.date(i + 1);
            const key = day.format(format);
            const focused = cursor.date() === i + 1;
            return (
              <button
                type="button"
                key={key}
                aria-label={key}
                aria-pressed={key === selected}
                aria-current={day.isSame(today, 'day') ? 'date' : undefined}
                style={
                  i === 0 ? { gridColumnStart: first.day() + 1 } : undefined
                }
                tabIndex={focused ? 0 : -1}
                ref={focused ? active : undefined}
                className={cn(
                  'mx-auto size-9 rounded-lg underline-offset-4 transition-colors aria-[current=date]:underline',
                  key === selected
                    ? 'bg-emerald-700 text-white'
                    : 'hover:bg-emerald-500/10 focus-visible:bg-emerald-500/15',
                )}
                onClick={() => choose(key)}
                onKeyDown={event => {
                  const delta = offsets[event.key];
                  if (!delta) return;
                  event.preventDefault();
                  setCursor(day.add(delta, 'day'));
                  requestAnimationFrame(() => active.current?.focus());
                }}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex justify-between border-t pt-2">
          <button
            type="button"
            className="text-muted-foreground hover:bg-muted rounded-md px-3 py-2"
            onClick={() => setOpen(false)}
          >
            {t('close')}
          </button>
          <button
            type="button"
            className="rounded-md px-3 py-2 font-medium text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
            onClick={() => choose(today.format(format))}
          >
            {t('calendar.today')}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
