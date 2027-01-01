'use client';
import {
  ArrowRight,
  Armchair,
  Flame,
  Headphones,
  LayoutGrid,
  Search,
  ShoppingBag,
  Smartphone,
} from 'lucide-react';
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
import { useI18n, useStaticTranslations } from '@/hooks/use-i18n';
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
      fetch('/api/search/suggestions?' + query + '&locale=' + locale, {
        signal,
        cache: 'no-store',
      })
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
const topics = [
  {
    match: /\b(headphones?|earbuds?)\b|耳机/i,
    Icon: Headphones,
    color: 'bg-orange-100 text-orange-800',
  },
  {
    match: /\b(smartphones?|phones?)\b|手机/i,
    Icon: Smartphone,
    color: 'bg-sky-100 text-sky-800',
  },
  {
    match: /\bfurniture\b|家具/i,
    Icon: Armchair,
    color: 'bg-emerald-100 text-emerald-800',
  },
];

function promptStyle(
  { label, href }: PublicPrompts['items'][number],
  term: string,
) {
  if (!term) {
    const topic = topics.find(({ match }) => match.test(label));
    if (topic) return topic;
  }
  if (href.startsWith('/products/'))
    return { Icon: ShoppingBag, color: 'bg-orange-100 text-orange-800' };
  if (href.startsWith('/products?category='))
    return { Icon: LayoutGrid, color: 'bg-sky-100 text-sky-800' };
  return { Icon: Search, color: 'bg-emerald-100 text-emerald-800' };
}

function PromptLabel({ label, term }: { label: string; term: string }) {
  if (!term || !label.toLowerCase().startsWith(term.toLowerCase()))
    return label;
  return (
    <>
      {label.slice(0, term.length)}
      <strong className="font-semibold text-emerald-800">
        {label.slice(term.length)}
      </strong>
    </>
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
  const { locale, t } = useStaticTranslations('navigation');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [keyboardHighlight, setKeyboardHighlight] = useState(false);
  const term = value.trim();
  const prefix = useDiscovery(
    open && term && suggestions ? 'q=' + encodeURIComponent(term) : '',
  );
  const items = term ? prefix : hot;
  const title = t(term ? 'searchSuggestions' : 'popularSearches');
  const TitleIcon = term ? Search : Flame;
  const visible = open && items.length > 0;
  const showKeyboardSelection = keyboardHighlight && !!items[active];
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
    if (e.key === 'Enter') {
      if (!visible || !items[active]) return close();
      e.preventDefault();
      return choose(active);
    }
    if (!items.length) return;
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
      <div className="bg-popover text-popover-foreground absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border shadow-xl">
        <div
          id={`${id}-title`}
          className="flex items-center gap-2 px-4 pt-3 pb-2 text-sm font-semibold"
        >
          <TitleIcon
            aria-hidden="true"
            className={
              term
                ? 'size-4 text-emerald-700'
                : 'size-4 fill-orange-100 text-orange-600'
            }
          />
          {title}
        </div>
        <ul
          id={id}
          role="listbox"
          onMouseMove={() => setKeyboardHighlight(false)}
          onMouseLeave={() => setKeyboardHighlight(true)}
          aria-labelledby={`${id}-title`}
          className="max-h-[min(20rem,45dvh)] overflow-y-auto overscroll-contain px-2 pb-2 text-sm"
        >
          {items.map((item, i) => {
            const { Icon, color } = promptStyle(item, term);
            return (
              <li
                key={`${id}-${i}`}
                aria-label={item.label}
                role="option"
                id={`${id}-${i}`}
                aria-selected={active === i}
                onMouseDown={e => e.preventDefault()}
                onClick={() => choose(i)}
                className={`group flex cursor-pointer items-center gap-3 rounded-xl p-2 ${
                  showKeyboardSelection
                    ? 'aria-selected:bg-dropdown-highlight aria-selected:text-emerald-900'
                    : 'hover:bg-dropdown-highlight hover:text-emerald-900'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`grid size-9 shrink-0 place-items-center rounded-xl ${color}`}
                >
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0 flex-1 font-medium wrap-anywhere">
                  <PromptLabel label={item.label} term={term} />
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className={`size-4 shrink-0 text-slate-400 ${
                    showKeyboardSelection
                      ? 'group-aria-selected:text-emerald-700'
                      : 'group-hover:text-emerald-700'
                  }`}
                />
              </li>
            );
          })}
        </ul>
      </div>
    ),
  };
}
