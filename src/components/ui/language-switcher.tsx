/**
 * 语言切换器组件 - shadcn/ui版本
 * 客户端语言切换，使用统一的i18n系统
 */

'use client';

import React from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger, 
} from '@/components/ui/dropdown-menu';
import { useI18n, useStaticTranslations } from '@/hooks/use-i18n';

interface LanguageSwitcherProps {
  className?: string;
  mode?: 'select' | 'button';
}

export default function LanguageSwitcher({ 
  className = '', 
  mode = 'select', 
}: LanguageSwitcherProps) {
  const { locale, language, languages, changeLocale, toggleLocale } = useI18n();

  const { t } = useStaticTranslations('navigation');

  if (languages.length < 2) return null;

  if (mode === 'button') {
    return (
      <Button 
        variant="ghost" 
        size="icon"
        className={`border-none focus-visible:ring-2 ${className}`}
        aria-label={t('changeLanguage')}
        onClick={toggleLocale}
        suppressHydrationWarning
      >
        <Globe className="h-4 w-4" />
        <span className="ml-1" suppressHydrationWarning>{language.flag}</span>
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={t('changeLanguage')}
          variant="ghost"
          size="sm"
          className={`border-none focus-visible:ring-2 ${className}`}
          suppressHydrationWarning
        >
          <Globe className="h-4 w-4" />
          <span className="mx-1.5" suppressHydrationWarning>{language.name}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {languages.map((lang) => (
          <DropdownMenuItem
            key={lang.code}
            onSelect={() => changeLocale(lang.code)}
            className={locale === lang.code ? 'bg-accent' : ''}
          >
            <span>{lang.name}</span>
            {locale === lang.code && <Check className="ml-auto size-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}