'use client';
import { ArrowRight } from 'lucide-react';
import { localLink } from '@/lib/i18n/locale';

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { useI18n } from '@/hooks/use-i18n';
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

function useDiscovery(query: string) {
  const { locale, preferences } = useI18n();
  const key = JSON.stringify([locale, preferences?.previous, query]);
  const [result, setResult] = useState<{
    key: string;
    items: PublicPrompts['items'];
  }>();
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const signal = controller.signal;
    const timer = setTimeout(() => {
      fetch('/api/search/suggestions?' + query + '&locale=' + locale, { signal, cache: 'no-store' })
        .then(async res => {
          if (!res.ok) throw Error();
          const { items } = await res.json();
          if (!signal.aborted) setResult({ key, items });
        })
        .catch(() => {
          if (!signal.aborted) setResult({ key, items: [] });
        });
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, query, locale]);
  return result?.key === key ? result.items : [];
}
export function EmptyPicks({ title }: { title: string }) {
  const { locale } = useI18n();
  const items = useDiscovery('mode=recommend');
  if (!items.length) return null;
  return (
    <section aria-label={title} className="mt-8 border-t pt-6">
      <h3 className="font-semibold">{title}</h3>
      <div className="mt-3 flex flex-wrap justify-center gap-3">
        {items.map(i => (
          <a
            key={i.href}
            className="record-link rounded-lg border text-sm font-medium"
            href={localLink(locale, i.href)}
          >
            {i.label}
            <ArrowRight
              aria-hidden="true"
              className="text-muted-foreground size-4 shrink-0"
            />
          </a>
        ))}
      </div>
    </section>
  );
}
export function useSearchPrompts(
  value: string,
  fallback: string,
  onChoose?: (label: string) => void,
) {
  const { placeholder, items: hot, suggestions } = useContext(Context);
  const id = useId();
  const router = useRouter();
  const { locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [keyboardHighlight, setKeyboardHighlight] = useState(false);
  const term = value.trim();
  const prefix = useDiscovery(
    open && term && suggestions ? 'q=' + encodeURIComponent(term) : '',
  );
  const items = term ? prefix : hot;
  const visible = open && items.length > 0;
  function close() {
    setOpen(false);
    setActive(-1);
  }
  function choose(index: number) {
    close();
    const item = items[index];
    router.push(localLink(locale, item.href));
    onChoose?.(item.label);
  }
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') return close();
    if (!items.length) return;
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
    setKeyboardHighlight(true);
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
      onInput: () => {
        setActive(-1);
        setOpen(true);
      },
      'aria-controls': visible ? id : undefined,
      'aria-activedescendant':
        visible && items[active] ? `${id}-${active}` : undefined,
    },
    list: visible && (
      <ul
        id={id}
        role="listbox"
        onMouseMove={() => setKeyboardHighlight(false)}
        onMouseLeave={() => setKeyboardHighlight(true)}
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
            className={`cursor-pointer rounded-md px-3 py-3 break-words ${
              keyboardHighlight && items[active]
                ? 'aria-selected:bg-accent'
                : 'hover:bg-accent'
            }`}
          >
            {item.label}
          </li>
        ))}
      </ul>
    ),
  };
}
