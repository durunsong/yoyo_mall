import { cn } from '@/lib/utils';

export function CountBadge({
  id,
  count,
  inline = false,
}: {
  id?: string;
  count: number;
  inline?: boolean;
}) {
  if (count <= 0) return null;
  return (
    <span
      id={id}
      role="img"
      aria-label={String(count)}
      className={cn(
        'ring-background pointer-events-none inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] leading-none font-semibold text-white tabular-nums shadow-sm ring-1',
        inline ? 'ml-auto' : 'absolute top-2 right-2',
      )}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}
