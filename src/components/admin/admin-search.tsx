'use client';

import { useI18n } from '@/hooks/use-i18n';
import { cn } from '@/lib/utils';
import { useState, useEffect, useRef } from 'react';
import {
  SearchX,
  Package,
  ShoppingCart,
  Users,
  FileText,
  Layout,
  Settings,
  Globe,
  CreditCard,
  Mail,
  Bell,
  Sparkles,
  Megaphone,
  LayoutDashboard,
  BarChart3,
  Home,
} from 'lucide-react';
import { ListSearch } from '@/components/ui/input';
import { useRouter } from 'next/navigation';
import { useDebounce } from 'use-debounce';
import { QuerySkeleton } from '@/components/ui/skeleton';

/**
 * 搜索结果类型
 */
interface SearchResult {
  id: string;
  type: 'product' | 'order' | 'user' | 'page' | 'setting';
  title: string;
  subtitle?: string;
  parent?: string;
  url: string;
}

/**
 * 后台全局搜索组件
 * 功能:
 * - 实时搜索商品、订单、用户
 * - 防抖优化
 * - 键盘导航
 * - 点击外部关闭
 */
export function AdminSearch() {
  const { locale } = useI18n();
  const zh = locale === 'zh-CN';
  const [failed, setFailed] = useState(false);
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [debouncedQuery] = useDebounce(query, 300);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [highlight, setHighlight] = useState<'hover' | 'arrow' | 'focus'>(
    'hover',
  );
  const searchRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (showResults) selectedRef.current?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex, showResults]);

  // 点击外部关闭搜索结果
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        searchRef.current &&
        !searchRef.current.contains(event.target as Node)
      ) {
        setShowResults(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 执行搜索
  useEffect(() => {
    if (!query.trim() || query !== debouncedQuery) return;
    const controller = new AbortController();
    async function performSearch() {
      try {
        const response = await fetch(
          `/api/admin/search?q=${encodeURIComponent(debouncedQuery)}&locale=${locale}`,
          { signal: controller.signal },
        );
        const data = await response.json();

        if (controller.signal.aborted) return;
        if (data.success) {
          setFailed(false);
          setResults(data.results || []);
          setSelectedIndex(-1);
        } else {
          setFailed(true);
          setResults([]);
        }
      } catch {
        if (controller.signal.aborted) return;
        setFailed(true);
        setResults([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    performSearch();
    return () => controller.abort();
  }, [query, debouncedQuery, locale]);

  // 键盘导航
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!showResults || e.nativeEvent.isComposing) return;

    switch (e.key) {
      case 'ArrowDown':
        setHighlight('arrow');
        e.preventDefault();
        setSelectedIndex(prev => (prev < results.length - 1 ? prev + 1 : prev));
        break;
      case 'ArrowUp':
        setHighlight('arrow');
        e.preventDefault();
        setSelectedIndex(prev => (prev > 0 ? prev - 1 : -1));
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedIndex >= 0 && selectedIndex < results.length) {
          handleResultClick(results[selectedIndex]);
        }
        break;
    }
  };

  // 点击搜索结果
  const handleResultClick = (result: SearchResult) => {
    if (result.url.startsWith(window.location.pathname + '#'))
      window.location.assign(result.url.slice(window.location.pathname.length));
    else router.push(result.url);
    setShowResults(false);
    setQuery('');
  };

  // 获取图标（根据标题和类型智能匹配）
  const getIcon = (result: SearchResult) => {
    const { type, title } = result;

    // 页面类型根据标题匹配
    if (type === 'page') {
      if (title.includes('仪表板'))
        return <LayoutDashboard className="h-4 w-4 text-blue-500" />;
      if (title.includes('商品'))
        return <Package className="h-4 w-4 text-blue-500" />;
      if (title.includes('订单'))
        return <ShoppingCart className="h-4 w-4 text-green-500" />;
      if (title.includes('用户'))
        return <Users className="h-4 w-4 text-purple-500" />;
      if (title.includes('数据') || title.includes('分析'))
        return <BarChart3 className="h-4 w-4 text-indigo-500" />;
      if (title.includes('首页'))
        return <Home className="h-4 w-4 text-orange-500" />;
      if (title.includes('Footer') || title.includes('页脚'))
        return <Layout className="h-4 w-4 text-pink-500" />;
      if (title.includes('邮件') || title.includes('订阅'))
        return <Mail className="h-4 w-4 text-cyan-500" />;
      if (title.includes('通知'))
        return <Bell className="h-4 w-4 text-yellow-500" />;
      if (title.includes('系统') || title.includes('设置'))
        return <Settings className="h-4 w-4 text-gray-500" />;
      return <FileText className="h-4 w-4 text-gray-500" />;
    }

    // 设置类型根据标题匹配
    if (type === 'setting') {
      if (title.includes('网站'))
        return <Globe className="h-4 w-4 text-blue-500" />;
      if (title.includes('支付'))
        return <CreditCard className="h-4 w-4 text-green-500" />;
      if (title.includes('邮件'))
        return <Mail className="h-4 w-4 text-cyan-500" />;
      if (title.includes('通知'))
        return <Bell className="h-4 w-4 text-yellow-500" />;
      if (title.includes('商详'))
        return <Sparkles className="h-4 w-4 text-purple-500" />;
      if (title.includes('公告'))
        return <Megaphone className="h-4 w-4 text-orange-500" />;
      return <Settings className="h-4 w-4 text-gray-500" />;
    }

    // 数据类型
    switch (type) {
      case 'product':
        return <Package className="h-4 w-4 text-blue-500" />;
      case 'order':
        return <ShoppingCart className="h-4 w-4 text-green-500" />;
      case 'user':
        return <Users className="h-4 w-4 text-purple-500" />;
      default:
        return <FileText className="h-4 w-4 text-gray-500" />;
    }
  };

  // 获取类型标签
  const getTypeLabel = (type: string) => {
    if (!zh) return type;
    switch (type) {
      case 'product':
        return '商品';
      case 'order':
        return '订单';
      case 'user':
        return '用户';
      case 'page':
        return '页面';
      case 'setting':
        return '设置';
      default:
        return '';
    }
  };

  // 获取类型标签颜色
  const getTypeLabelColor = (type: string) => {
    switch (type) {
      case 'product':
        return 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300';
      case 'order':
        return 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300';
      case 'user':
        return 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300';
      case 'page':
        return 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300';
      case 'setting':
        return 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300';
      default:
        return 'bg-gray-100 text-gray-600';
    }
  };

  return (
    <div
      ref={searchRef}
      className="mx-auto w-full max-w-md min-w-0"
      onKeyDown={event => {
        if (
          event.key === 'Escape' &&
          !event.nativeEvent.isComposing &&
          showResults
        ) {
          event.preventDefault();
          event.currentTarget.querySelector('input')?.focus();
          setShowResults(false);
          setQuery('');
        }
      }}
      onBlur={event => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          setShowResults(false);
      }}
    >
      <ListSearch
        clearable
        clearLabel={zh ? '清空输入' : 'Clear search'}
        type="text"
        autoComplete="off"
        aria-label={zh ? '后台搜索' : 'Admin search'}
        placeholder={zh ? '搜索商品、订单、用户…' : 'Search admin…'}
        value={query}
        onChange={e => {
          const value = e.target.value;
          setQuery(value);
          setHighlight('hover');
          setFailed(false);
          setLoading(Boolean(value.trim()));
          setResults([]);
          setSelectedIndex(-1);
          setShowResults(Boolean(value.trim()));
        }}
        onKeyDown={handleKeyDown}
        onFocus={() => setShowResults(Boolean(query.trim()))}
        className="bg-muted/40 border-input/75 focus:bg-background rounded-lg pr-9 pl-9 text-ellipsis placeholder:text-sm sm:pl-10"
      >
        {showResults && query === debouncedQuery && (
          <div className="shop-panel bg-popover text-popover-foreground motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 absolute top-full left-1/2 z-50 mt-2 flex max-h-[calc(100dvh-5rem)] w-[calc(100vw-1rem)] -translate-x-1/2 flex-col overflow-hidden sm:w-full">
            <span className="sr-only" aria-live="polite">
              {results[selectedIndex]?.title}
            </span>
            <div
              onMouseMove={() => setHighlight('hover')}
              onMouseLeave={() => {
                if (selectedIndex >= 0) setHighlight('arrow');
              }}
              className="max-h-[32rem] min-h-0 overflow-y-auto overscroll-contain"
            >
              {loading ? (
                <QuerySkeleton />
              ) : failed ? (
                <p role="alert" className="text-destructive p-4 text-sm">
                  {zh ? '搜索不可用，请重新输入' : 'Unavailable. Search again.'}
                </p>
              ) : results.length ? (
                results.map((result, index) => (
                  <button
                    key={`${result.type}:${result.id}`}
                    ref={index === selectedIndex ? selectedRef : undefined}
                    type="button"
                    onClick={() => handleResultClick(result)}
                    onFocus={() => setHighlight('focus')}
                    className={cn(
                      'flex w-full items-start gap-3 px-4 py-3 text-left focus-visible:-outline-offset-2',
                      highlight === 'hover' &&
                        (selectedIndex >= 0
                          ? 'hover:bg-emerald-600/10'
                          : 'hover:bg-muted/70'),
                      highlight === 'focus' && 'focus-visible:bg-muted',
                      highlight === 'arrow' &&
                        index === selectedIndex &&
                        'bg-emerald-600/10',
                    )}
                  >
                    <span className="mt-0.5 shrink-0">{getIcon(result)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span
                          className="truncate text-sm font-medium"
                          title={result.title}
                        >
                          {result.title}
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${getTypeLabelColor(result.type)}`}
                        >
                          {getTypeLabel(result.type)}
                        </span>
                      </span>
                      {(result.subtitle || result.parent) && (
                        <span className="mt-1 line-clamp-2 text-xs leading-4 wrap-anywhere text-slate-600 dark:text-slate-300">
                          {result.subtitle || result.parent}
                        </span>
                      )}
                    </span>
                  </button>
                ))
              ) : (
                <div role="status" className="px-4 py-6 text-center text-sm">
                  <SearchX className="text-muted-foreground mx-auto mb-2 size-5" />
                  <p>{zh ? '未找到相关结果' : 'No matches'}</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {zh
                      ? '试试搜索商品、订单或系统设置'
                      : 'Try products, orders or settings'}
                  </p>
                </div>
              )}
            </div>
            {!loading && results.length > 0 && (
              <div className="bg-muted/40 hidden shrink-0 items-center justify-between border-t px-4 py-2 text-xs text-slate-600 sm:flex dark:text-slate-300">
                <span role="status">
                  {zh
                    ? `${results.length} 个结果`
                    : `${results.length} results`}
                </span>
                <span>
                  {zh
                    ? '↑↓ 导航 · Enter 选择 · Esc 关闭'
                    : '↑↓ Navigate · Enter Select · Esc Close'}
                </span>
              </div>
            )}
          </div>
        )}
      </ListSearch>
    </div>
  );
}
