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
import { recentSearches, rememberSearch } from './search-history';
import { submittedSearch } from '@/lib/products/search-tracking';
import { buildProductSearchHref } from '@/lib/products/query';
import { StorefrontImage } from '@/components/ui/storefront-image';
import { formatCatalogPrice } from '@/lib/currency';
import { correction } from './search-correction';
import { catalogPath, localLink } from '@/lib/i18n/locale';

import {
  Fragment,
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

type Suggestion = PublicPrompts['items'][number] & {
  product?: {
    image?: string;
    category: string;
    price: number;
    currency: string;
    name: string;
  };
};

function useDiscovery(query: string) {
  const { locale, preferences } = useI18n();
  const key = JSON.stringify([locale, preferences?.previous, query]);
  const [result, setResult] = useState<{
    key: string;
    items: Suggestion[];
  }>();
  useEffect(() => {
    if (!query || typeof fetch !== 'function') return;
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
function historyScope(
  owner: string | null | undefined,
  locale: string,
  market?: string,
) {
  return 'search:recent:' + JSON.stringify([owner, locale, market]);
}

export function EmptyPicks({
  title,
  query = '',
}: {
  title: string;
  query?: string;
}) {
  const { locale, t, preferences } = useStaticTranslations('navigation');
  const { items: hot } = useContext(Context);
  const items = useDiscovery('mode=recommend&cards=1');
  const catalog = catalogPath(locale, 'products');
  const retry = correction(
    query,
    [...hot, ...items].flatMap((item: Suggestion) => [
      new URLSearchParams(item.href.split('?')[1]).get('search') ?? '',
      item.label,
      item.product?.name ?? '',
    ]),
  );
  return (
    <div className="mt-3 text-left">
      {retry && (
        <a
          className="text-primary flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm hover:bg-emerald-100"
          href={buildProductSearchHref(retry, catalog)}
          onClick={() =>
            rememberSearch(
              historyScope(preferences?.owner, locale, preferences?.previous),
              retry,
            )
          }
        >
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <span className="font-medium wrap-anywhere">
            {t('didYouMean', { term: retry })}
          </span>
          <ArrowRight className="ml-auto size-4 shrink-0" aria-hidden="true" />
        </a>
      )}
      <div className="mt-6 flex items-center justify-between gap-2">
        {items.length > 0 && <h3 className="text-lg font-semibold">{title}</h3>}
        <a
          href={catalog}
          className="text-primary flex items-center gap-1 text-sm font-semibold hover:underline"
        >
          {t('allProducts')}{' '}
          <ArrowRight aria-hidden="true" className="size-4" />
        </a>
      </div>
      {items.length > 0 && (
        <section
          aria-label={title}
          className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
        >
          {items.map(item => (
            <a
              key={item.href}
              aria-label={item.label}
              href={localLink(locale, item.href)}
              className="min-w-0 text-sm font-medium wrap-anywhere hover:underline"
            >
              {item.product?.image && (
                <span className="bg-muted relative mb-2 block aspect-square overflow-hidden rounded-xl">
                  <StorefrontImage
                    alt=""
                    src={item.product.image}
                    sizes="(max-width: 640px) 46vw, 280px"
                    className="object-cover"
                  />
                </span>
              )}
              {item.label}
              {item.product && (
                <span className="mt-1 block text-base font-semibold">
                  {formatCatalogPrice(
                    item.product.price,
                    item.product.currency,
                    locale,
                  )}
                </span>
              )}
            </a>
          ))}
        </section>
      )}
    </div>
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
  const { locale, t, preferences } = useStaticTranslations('navigation');
  const historyKey = historyScope(
    preferences?.owner,
    locale,
    preferences?.previous,
  );
  const [history, setHistory] = useState<{ key: string; terms: string[] }>();
  const recent = history?.key === historyKey ? history.terms : [];
  function show() {
    setHistory({ key: historyKey, terms: recentSearches(historyKey) });
    setOpen(true);
  }
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<{ index: number; href?: string }>();
  const [keyboardHighlight, setKeyboardHighlight] = useState(false);
  const term = value.trim();
  const prefix = useDiscovery(
    open && suggestions
      ? term
        ? 'q=' + encodeURIComponent(term) + '&cards=1'
        : 'mode=recommend&cards=1'
      : '',
  );
  const historyItems = term
    ? []
    : recent.map(label => ({ label, href: buildProductSearchHref(label) }));
  const products = term
    ? []
    : prefix
        .filter(item => item.product && !hot.some(h => h.href === item.href))
        .slice(0, 3);
  const items: Suggestion[] = term
    ? suggestions && !prefix.length
      ? [{ label: term, href: buildProductSearchHref(term) }]
      : prefix
    : [...historyItems, ...hot, ...products];
  const title = t(
    term
      ? 'searchSuggestions'
      : hot.length
        ? 'popularSearches'
        : historyItems.length
          ? 'recentSearches'
          : 'recommendedProducts',
  );
  const TitleIcon = term ? Search : Flame;
  const visible = open && items.length > 0;
  const active =
    selected && items[selected.index]?.href === selected.href
      ? selected.index
      : -1;
  function setActive(index: number) {
    setSelected(index < 0 ? undefined : { index, href: items[index]?.href });
  }
  const showKeyboardSelection = keyboardHighlight && !!items[active];
  function close() {
    setOpen(false);
    setActive(-1);
  }
  function choose(index: number) {
    close();
    const item = items[index];
    const href = localLink(locale, item.href);
    const search = new URLSearchParams(item.href.split('?')[1]).get('search');
    if (search) {
      rememberSearch(historyKey, search);
      submittedSearch(search, href);
    }
    router.push(href);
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
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) show();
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
        ?.scrollIntoView?.({ block: 'nearest' }),
    );
  }
  return {
    submit(term: string) {
      close();
      rememberSearch(historyKey, term);
    },
    input: {
      placeholder: placeholder || fallback,
      onFocus: show,
      onClick: show,
      onBlur: (event: React.FocusEvent<HTMLInputElement>) => {
        if (event.relatedTarget?.id !== id + '-clear') close();
      },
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
      <div
        className="bg-popover text-popover-foreground absolute inset-x-0 top-full z-50 mt-2 max-h-[min(34rem,60dvh)] overflow-y-auto overscroll-contain rounded-2xl border p-2 text-sm shadow-xl"
        onMouseDown={e => e.preventDefault()}
      >
        {historyItems.length > 0 && (
          <div className="flex items-center justify-between gap-2 px-2">
            <span className="text-base font-semibold">
              {t('recentSearches')}
            </span>
            <button
              type="button"
              id={id + '-clear'}
              className="text-primary min-h-10 text-xs font-medium"
              onBlur={close}
              onClick={e => {
                e.currentTarget
                  .closest('form')
                  ?.querySelector<HTMLInputElement>('input[name="search"]')
                  ?.focus();
                try {
                  sessionStorage.removeItem(historyKey);
                } catch {
                  // Session storage is optional.
                }
                setHistory(undefined);
                setActive(-1);
              }}
            >
              {t('clearRecentSearches')}
            </button>
          </div>
        )}
        <div
          id={id}
          role="listbox"
          onMouseMove={() => setKeyboardHighlight(false)}
          onMouseLeave={() => setKeyboardHighlight(true)}
          aria-label={title}
        >
          {historyItems.length > 0 && (
            <div
              role="group"
              aria-label={t('recentSearches')}
              className="flex flex-wrap gap-2 px-2 py-1"
            >
              {historyItems.map(({ label }, i) => (
                <div
                  key={label}
                  id={id + '-' + i}
                  role="option"
                  aria-selected={i === active}
                  className="bg-muted hover:bg-dropdown-highlight aria-selected:bg-dropdown-highlight aria-selected:text-primary cursor-pointer rounded-full px-3 py-2 wrap-anywhere"
                  onClick={() => choose(i)}
                >
                  {label}
                </div>
              ))}
            </div>
          )}
          {(term || hot.length > 0) && (
            <div
              role="presentation"
              className="flex items-center gap-1 px-2 pt-3 pb-2 text-base font-semibold"
            >
              <TitleIcon aria-hidden="true" className="text-primary size-4" />
              {title}
            </div>
          )}
          {items.slice(historyItems.length).map((item, index) => {
            const i = index + historyItems.length;
            const { Icon, color } = promptStyle(item, term);
            return (
              <Fragment key={i}>
                {!term && index === hot.length && (
                  <div
                    role="presentation"
                    className="px-2 pt-4 pb-2 text-base font-semibold"
                  >
                    {t('recommendedProducts')}
                  </div>
                )}
                <div
                  aria-label={item.label}
                  role="option"
                  id={`${id}-${i}`}
                  aria-selected={active === i}
                  onClick={() => choose(i)}
                  className={`group flex cursor-pointer items-center gap-3 rounded-xl p-2 ${
                    showKeyboardSelection
                      ? 'aria-selected:bg-dropdown-highlight aria-selected:text-emerald-900'
                      : 'hover:bg-dropdown-highlight hover:text-emerald-900'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl ${color}`}
                  >
                    {item.product?.image ? (
                      <StorefrontImage
                        alt=""
                        src={item.product.image}
                        sizes="44px"
                        className="object-cover"
                      />
                    ) : (
                      <Icon className="size-5" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1 font-medium wrap-anywhere">
                    <PromptLabel label={item.label} term={term} />
                    {item.product && (
                      <span className="text-muted-foreground mt-0.5 block text-xs font-normal">
                        {item.product.category}
                      </span>
                    )}
                  </span>
                  {item.product ? (
                    <span className="max-w-[40%] font-semibold wrap-anywhere tabular-nums">
                      {formatCatalogPrice(
                        item.product.price,
                        item.product.currency,
                        locale,
                      )}
                    </span>
                  ) : (
                    <ArrowRight
                      aria-hidden="true"
                      className={`size-4 shrink-0 text-slate-400 ${
                        showKeyboardSelection
                          ? 'group-aria-selected:text-emerald-700'
                          : 'group-hover:text-emerald-700'
                      }`}
                    />
                  )}
                </div>
              </Fragment>
            );
          })}
        </div>
      </div>
    ),
  };
}
