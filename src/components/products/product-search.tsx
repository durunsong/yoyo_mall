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
  placeholder?: string;
  onSearch?: (value: string) => void;
  className?: string;
}

export default function ProductSearch({ 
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

  const prompts = useSearchPrompts(searchValue, placeholder ?? t('searchPlaceholder'), onSearch);

  return (
    <form
      className={`relative flex ${className}`}
      role="search"
      action={pathname}
      method="get"
      onSubmit={(event) => {
        event.preventDefault();
        const term = String(new FormData(event.currentTarget).get('search') ?? '');
        const href = buildProductSearchHref(term, pathname);
        submittedSearch(term, href);
        router.push(href);
        onSearch?.(term);
      }}
    >
      <Input
        type="text"
        name="search"
        {...prompts.input}
        aria-label={placeholder ?? t('searchPlaceholder')}
        autoComplete="off"
        ref={input}
        onChange={(e) => setSearchValue(e.target.value)}
        className="rounded-full bg-muted/60 pr-20 pl-4"
      />

      {prompts.list}
      {searchValue && (
        <button
          type="button"
          onClick={() => {
            if (input.current) input.current.value = '';
            setSearchValue('');
            onSearch?.('');
            router.push(pathname);
          }}
          className="absolute right-11 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={t('clearSearch')}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}

      <Button
        type="submit"
        variant="ghost"
        size="icon"
        className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2 hover:bg-accent"
        aria-label={t('search')}
      >
        <Search className="h-4 w-4" aria-hidden="true" />
      </Button>
    </form>
  );
}
