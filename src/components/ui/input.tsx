'use client';

import * as React from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface InputProps extends React.ComponentProps<'input'> {
  clearable?: boolean;
  clearLabel?: string;
  onClear?: () => void;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      clearable = false,
      clearLabel,
      onClear,
      value,
      onChange,
      ...props
    },
    ref,
  ) => {
    const [hasText, setHasText] = React.useState(
      () => String(props.defaultValue ?? '') !== '',
    );
    const canClear =
      clearable &&
      !props.disabled &&
      !props.readOnly &&
      (value == null ? hasText : String(value) !== '');
    const field = (
      <input
        {...props}
        ref={ref}
        className={cn(
          'shop-field file:text-foreground placeholder:text-muted-foreground flex h-10 w-full min-w-0 px-3 py-1 text-base file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
          canClear && 'pr-9',
          className,
        )}
        value={value}
        onChange={
          clearable
            ? event => {
                if (value == null) setHasText(event.currentTarget.value !== '');
                onChange?.(event);
              }
            : onChange
        }
      />
    );
    if (!clearable) return field;

    return (
      <div className="relative w-full">
        {field}
        {canClear && (
          <button
            type="button"
            onClick={event => {
              const input = event.currentTarget
                .previousElementSibling as HTMLInputElement;
              // Use the browser setter so React receives a normal input event with the real target.
              Object.getOwnPropertyDescriptor(
                HTMLInputElement.prototype,
                'value',
              )?.set?.call(input, '');
              input.dispatchEvent(new Event('input', { bubbles: true }));
              input.focus();
              onClear?.();
            }}
            className="text-muted-foreground hover:bg-muted hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1 transition-colors"
            aria-label={clearLabel ?? '清空输入'}
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
    );
  },
);
Input.displayName = 'Input';

// Bound the entire search control so clear buttons and suggestions stay anchored.
function ListSearch({ children, className, ...props }: InputProps) {
  return (
    <div className="relative max-w-md min-w-0 flex-[1_1_18rem]">
      <Search
        aria-hidden="true"
        className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2"
      />
      <Input
        aria-label={props.placeholder}
        {...props}
        className={cn('pl-10 placeholder:text-sm', className)}
      />
      {children}
    </div>
  );
}

export { Input, ListSearch };
