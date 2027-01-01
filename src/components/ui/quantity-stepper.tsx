'use client';

import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from './button';

type Props = {
  value: number;
  max?: number;
  label: string;
  decrease: string;
  increase: string;
  compact?: boolean;
  disabled?: boolean;
  onChange: (quantity: number) => void | Promise<void>;
};

export function QuantityStepper({
  value, max = 100, label, decrease, increase, compact, disabled, onChange,
}: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const [pending, setPending] = useState<number | null>(null);
  const locked = disabled || max < 1 || pending !== null;
  const amount = Math.min(max, Number(draft) || value);
  const buttonClass = `${compact ? 'size-8' : 'size-9'} focus-visible:-outline-offset-4! focus-visible:ring-0 focus-visible:ring-offset-0`;

  // Keep partial numbers local. In the cart a write of zero means deletion.
  function commit(next: number) {
    setDraft(null);
    if (locked || next === value || next < 1 || next > max) return;
    const update = onChange(next);
    if (update) {
      setPending(next);
      void update.finally(() => setPending(null));
    }
  }

  return (
    <div
      role="group"
      aria-label={label}
      className="flex shrink-0 items-center rounded-xl border has-[input:focus]:border-primary has-[input:focus]:ring-2 has-[input:focus]:ring-primary/15 forced-colors:has-[input:focus]:outline-2"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={buttonClass}
        aria-label={decrease}
        disabled={locked || amount <= 1}
        onPointerDown={event => event.preventDefault()}
        onClick={() => commit(amount - 1)}
      >
        <Minus className={compact ? 'size-3.5' : 'size-4'} />
      </Button>
      <input
        type="text"
        role="spinbutton"
        inputMode="numeric"
        enterKeyHint="done"
        autoComplete="off"
        aria-label={label}
        aria-valuemin={1}
        aria-valuemax={Math.max(1, max)}
        aria-valuenow={pending ?? (Number(draft) || value)}
        data-quantity-draft={draft !== null || undefined}
        disabled={locked}
        value={draft ?? pending ?? value}
        className="h-8 w-9 min-w-0 rounded-md bg-transparent text-center text-base font-medium tabular-nums selection:bg-primary/15! focus-visible:outline-none! md:text-sm"
        onFocus={event => event.currentTarget.select()}
        onChange={event => {
          const text = event.target.value;
          if (/^\d*$/.test(text)) setDraft(Number(text) > max ? String(max) : text);
        }}
        onBlur={() => {
          if (Number(draft) > 0) commit(amount);
          else setDraft(null);
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          switch (event.key) {
            case 'Enter':
              event.preventDefault();
              event.currentTarget.blur();
              break;
            case 'Escape':
              event.preventDefault();
              setDraft(null);
              break;
            case 'ArrowUp':
            case 'ArrowDown':
              event.preventDefault();
              commit(Math.min(max, Math.max(1, amount + (event.key === 'ArrowUp' ? 1 : -1))));
          }
        }}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={buttonClass}
        aria-label={increase}
        disabled={locked || amount >= max}
        onPointerDown={event => event.preventDefault()}
        onClick={() => commit(amount + 1)}
      >
        <Plus className={compact ? 'size-3.5' : 'size-4'} />
      </Button>
    </div>
  );
}
