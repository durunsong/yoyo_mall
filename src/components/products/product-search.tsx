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
      className={`relative min-w-0 ${className}`}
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
        className={`focus:border-primary rounded-full border-transparent bg-[#f1f5f3] pl-4 text-ellipsis shadow-none placeholder:text-slate-600 dark:bg-muted dark:placeholder:text-muted-foreground ${searchValue ? 'pr-20' : 'pr-12'}`}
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
          className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring absolute top-1/2 right-10 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none"
          aria-label={t('clearSearch')}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      {prompts.list}
      <Button
        type="submit"
        size="icon"
        className="absolute top-1/2 right-1 size-8 -translate-y-1/2 rounded-full"
        aria-label={t('search')}
      >
        <Search className="size-4" aria-hidden="true" />
      </Button>
    </form>
  );
}
