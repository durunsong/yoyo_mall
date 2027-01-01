/**
 * 骨架屏组件
 * 用于显示加载状态的占位符
 */

import { cn } from '@/lib/utils';

interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  animate?: boolean;
}

export function Skeleton({
  className,
  animate = true,
  ...props
}: SkeletonProps) {
  return (
    <div
      className={cn(
        'skeleton-wave rounded-md',
        !animate && 'after:hidden',
        className,
        'border-0 shadow-none',
      )}
      aria-hidden="true"
      {...props}
    />
  );
}

export function QuerySkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn('space-y-3 p-4', className, 'border-0 shadow-none')}
      role="status"
      aria-label="正在加载"
    >
      {[0, 1].map(index => (
        <div key={index} className="flex items-center gap-3">
          <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
          <Skeleton className="h-7 w-16 shrink-0 rounded-md" />
        </div>
      ))}
    </div>
  );
}

// 卡片骨架屏
export function CardSkeleton() {
  return (
    <div className="bg-card rounded-lg p-6 shadow-sm">
      <div className="space-y-3">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-20 w-full" />
      </div>
    </div>
  );
}

// 表格骨架屏
export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-12 w-12 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function LoadingRegion({
  children,
  className,
}: React.PropsWithChildren<{ className?: string }>) {
  return (
    <div role="status" className="min-w-0">
      <span className="sr-only [&:lang(en)]:hidden [&:lang(ja)]:hidden">正在加载</span>
      <span className="sr-only hidden [&:lang(en)]:block">Loading</span>
      <span className="sr-only hidden [&:lang(ja)]:block">読み込み中</span>
      <div aria-hidden="true" className={className}>
        {children}
      </div>
    </div>
  );
}

export function ShopPageSkeleton({ children }: React.PropsWithChildren) {
  return (
    <LoadingRegion className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-4 py-8">{children}</div>
    </LoadingRegion>
  );
}

export function TabsSkeleton({
  count,
  className,
}: {
  count: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'bg-muted/70 flex w-fit max-w-full gap-1 overflow-hidden rounded-lg border p-1',
        className,
      )}
    >
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-9 w-20 flex-none" />
      ))}
    </div>
  );
}

export function ListSearchSkeleton() {
  return <Skeleton className="h-10 max-w-md min-w-0 flex-[1_1_18rem]" />;
}

export function ProductCardSkeleton({
  wishlist = false,
}: {
  wishlist?: boolean;
}) {
  return (
    <div
      className={cn(
        'min-w-0 overflow-hidden',
        wishlist && 'bg-card rounded-lg border',
      )}
    >
      <div className="relative">
        <Skeleton className={cn('aspect-square w-full', wishlist ? 'rounded-none' : 'rounded-xl')} />
        <div className="bg-card absolute top-2 right-2 size-9 rounded-full" />
      </div>
      {wishlist ? (
        <div className="p-4">
          <Skeleton className="h-6 w-4/5" />
          <Skeleton className="mt-1 h-5 w-2/5" />
          <Skeleton className="mt-2 h-7 w-1/2" />
          <Skeleton className="mt-2 h-6 w-16 rounded-full" />
          <Skeleton className="mt-4 h-10 w-full" />
        </div>
      ) : (
        <div className="mt-2.5 flex flex-col gap-1">
          <Skeleton className="h-5 w-4/5 sm:h-6" />
          <Skeleton className="h-4 w-2/5" />
          <div className="flex items-center justify-between gap-1 pt-1">
            <Skeleton className="h-7 w-1/2" />
            <Skeleton className="size-8 shrink-0 rounded-full lg:size-10" />
          </div>
        </div>
      )}
    </div>
  );
}

export const productGridClassName =
  'grid grid-cols-2 gap-x-3 gap-y-[22px] sm:grid-cols-3 sm:gap-x-[18px] sm:gap-y-6 lg:grid-cols-4 lg:gap-x-[22px] lg:gap-y-8 min-[1150px]:grid-cols-5';

export function ProductGridSkeleton({
  count = 10,
  wishlist = false,
  className,
}: {
  count?: number;
  wishlist?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={className ?? productGridClassName}
    >
      {Array.from({ length: Math.min(count, 10) }, (_, i) => (
        <ProductCardSkeleton key={i} wishlist={wishlist} />
      ))}
    </div>
  );
}

// 订单卡片骨架屏
export function OrderCardSkeleton() {
  return (
    <div className="bg-card rounded-lg p-6 shadow-sm">
      <div className="mb-4 flex items-start justify-between">
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-32" />
        </div>
        <Skeleton className="h-6 w-20" />
      </div>
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <Skeleton className="h-16 w-16 rounded" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between pt-4">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-6 w-28" />
      </div>
    </div>
  );
}

// 页面骨架屏
export function PageSkeleton() {
  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div className="space-y-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96" />
      </div>

      {/* 统计卡片 */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>

      {/* 主要内容 */}
      <div className="bg-card rounded-lg p-6 shadow-sm">
        <div className="space-y-4">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-10 w-full" />
          <TableSkeleton rows={8} />
        </div>
      </div>
    </div>
  );
}

// 通知列表项骨架屏
export function NotificationItemSkeleton() {
  return (
    <div className="relative mb-2 p-4 last:mb-0">
      <div className="flex items-start gap-4 pl-4">
        {/* 图标骨架 - 匹配实际图标容器（p-2 rounded-full，图标 h-5 w-5） */}
        <Skeleton className="h-9 w-9 flex-shrink-0 rounded-full" />

        {/* 内容骨架 */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            {/* 标题 */}
            <Skeleton className="mb-1 h-4 w-32" />

            {/* 删除按钮骨架 */}
            <Skeleton className="h-4 w-4 flex-shrink-0 rounded opacity-0" />
          </div>

          {/* 消息内容 - 匹配实际的两行文本 */}
          <Skeleton className="mt-1 h-3.5 w-full" />
          <Skeleton className="mt-1 h-3.5 w-3/4" />

          {/* 时间 */}
          <Skeleton className="mt-2 h-3 w-20" />
        </div>
      </div>
    </div>
  );
}

export function NotificationsPageSkeleton({ items = 5 }: { items?: number }) {
  return (
    <LoadingRegion className="container mx-auto max-w-4xl px-4 py-8">
      <div className="bg-card rounded-lg border">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <Skeleton className="h-6 w-36" />
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <TabsSkeleton count={2} className="[&>*]:w-14" />
            <Skeleton className="h-9 w-24" />
          </div>
        </div>
        {Array.from({ length: items }, (_, i) => (
          <NotificationItemSkeleton key={i} />
        ))}
      </div>
    </LoadingRegion>
  );
}
