/**
 * 商品搜索组件 - shadcn/ui版本
 * 商品搜索功能
 */

'use client';
import { catalogPath } from '@/lib/i18n/locale';

import { submittedSearch } from '@/lib/products/search-tracking';
import { useSearchPrompts } from './search-prompts';

import { useStaticTranslations } from '@/hooks/use-i18n';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { buildProductSearchHref } from '@/lib/products/query';

interface ProductSearchProps {
  autoFocus?: boolean;
  placeholder?: string;
  onSearch?: (value: string) => void;
  className?: string;
}

export default function ProductSearch({
  autoFocus,
  placeholder,
  onSearch,
  className = '',
}: ProductSearchProps) {
  const { t, locale } = useStaticTranslations('navigation');
  const pathname = catalogPath(locale, 'products');
  const router = useRouter();
  // Leave the submitted value in the DOM so hydration cannot erase early typing.
  const input = useRef<HTMLInputElement>(null);
  const [searchValue, setSearchValue] = useState('');

  const prompts = useSearchPrompts(
    searchValue,
    placeholder ?? t('searchPlaceholder'),
    onSearch,
  );

  return (
    <form
      className={`relative flex min-w-0 items-center gap-2 ${className}`}
      role="search"
      action={pathname}
      method="get"
      onSubmit={event => {
        event.preventDefault();
        const term = String(
          new FormData(event.currentTarget).get('search') ?? '',
        );
        const href = buildProductSearchHref(term, pathname);
        prompts.submit(term);
        submittedSearch(term, href);
        router.push(href);
        onSearch?.(term);
      }}
    >
      <div className="relative min-w-0 flex-1">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
        />
        <Input
          type="text"
          name="search"
          enterKeyHint="search"
          maxLength={80}
          role="combobox"
          aria-expanded={!!prompts.list}
          aria-autocomplete="list"
          {...prompts.input}
          aria-label={placeholder ?? t('searchPlaceholder')}
          autoComplete="off"
          autoFocus={autoFocus}
          ref={input}
          onChange={e => setSearchValue(e.target.value)}
          className={`focus:border-primary rounded-full border-transparent bg-[#f1f5f3] pl-9 text-ellipsis shadow-none placeholder:text-slate-600 ${searchValue ? 'pr-10' : 'pr-3'}`}
        />

        {searchValue && (
          <button
            type="button"
            onClick={() => {
              if (input.current) input.current.value = '';
              setSearchValue('');
              onSearch?.('');
              router.push(pathname);
            }}
            className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring absolute top-1/2 right-1 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none"
            aria-label={t('clearSearch')}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
      {prompts.list}
      <Button
        type="submit"
        variant="ghost"
        className="text-primary sm:bg-primary sm:text-primary-foreground sm:hover:bg-primary/90 sm:hover:text-primary-foreground h-10 px-0 text-sm font-semibold hover:bg-transparent hover:underline sm:w-10 sm:rounded-full"
        aria-label={t('search')}
      >
        <Search className="hidden size-4 sm:block" aria-hidden="true" />
        <span className="sm:hidden">{t('search')}</span>
      </Button>
    </form>
  );
}
