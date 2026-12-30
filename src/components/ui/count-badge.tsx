import { cn } from '@/lib/utils';

export function CountBadge({
  id,
  count,
  inline,
  children,
}: {
  id?: string;
  count: number;
} & (
  | { inline: true; children?: never }
  | { inline?: false; children: React.ReactElement }
)) {
  const badge = count > 0 && (
    <span
      id={id}
      role="img"
      aria-label={String(count)}
      className={cn(
        'ring-background pointer-events-none inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] leading-none font-semibold text-white tabular-nums shadow-sm ring-1',
        inline ? 'ml-auto' : 'absolute -right-3 z-10',
        !inline && (count < 10 ? '-top-3' : '-top-3.5'),
      )}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
  if (inline) return badge;
  return (
    <span className="relative inline-flex shrink-0">
      {children}
      {badge}
    </span>
  );
}
