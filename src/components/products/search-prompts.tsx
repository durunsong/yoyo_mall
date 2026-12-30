'use client';

import {
  createContext,
  useContext,
  useId,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import type { PublicPrompts } from '@/lib/products/prompts';

const Context = createContext<PublicPrompts>({ placeholder: '', items: [] });
export function PromptProvider({
  value,
  children,
}: {
  value: PublicPrompts;
  children: ReactNode;
}) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSearchPrompts(
  value: string,
  fallback: string,
  onChoose?: (label: string) => void,
) {
  const { placeholder, items } = useContext(Context);
  const id = useId();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const visible = open && !value.trim() && items.length > 0;
  function close() {
    setOpen(false);
    setActive(-1);
  }
  function choose(index: number) {
    close();
    const item = items[index];
    router.push(item.href);
    onChoose?.(item.label);
  }
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing || !items.length || value.trim()) return;
    if (e.key === 'Escape') return close();
    if (e.key === 'Enter' && visible && items[active]) {
      e.preventDefault();
      return choose(active);
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    setOpen(true);
    const index =
      e.key === 'ArrowDown'
        ? (active + 1) % items.length
        : active <= 0
          ? items.length - 1
          : active - 1;
    setActive(index);
    requestAnimationFrame(() =>
      document
        .getElementById(`${id}-${index}`)
        ?.scrollIntoView({ block: 'nearest' }),
    );
  }
  return {
    input: {
      placeholder: placeholder || fallback,
      onFocus: () => setOpen(true),
      onClick: () => setOpen(true),
      onBlur: close,
      onKeyDown,
      onInput: () => setActive(-1),
      'aria-controls': visible ? id : undefined,
      'aria-activedescendant':
        visible && items[active] ? `${id}-${active}` : undefined,
    },
    list: visible && (
      <ul
        id={id}
        role="listbox"
        aria-label={placeholder || fallback}
        className="bg-popover text-popover-foreground absolute inset-x-0 top-full z-50 mt-1 max-h-64 overflow-auto rounded-lg border p-1 text-sm shadow-lg"
      >
        {items.map((item, i) => (
          <li
            key={i}
            role="option"
            id={`${id}-${i}`}
            aria-selected={active === i}
            onMouseDown={e => e.preventDefault()}
            onClick={() => choose(i)}
            className="hover:bg-accent aria-selected:bg-accent cursor-pointer rounded-md px-3 py-3 break-words"
          >
            {item.label}
          </li>
        ))}
      </ul>
    ),
  };
}
