import {
  LoadingRegion,
  ProductGridSkeleton,
  Skeleton,
} from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <LoadingRegion className="mx-auto max-w-7xl px-4 pt-3.5 pb-8 sm:px-6 lg:px-8 lg:pt-10">
      <div className="mb-2.5 flex h-10 items-center justify-between gap-3 lg:mb-5">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-5 w-28" />
      </div>
      <div className="mb-4 flex gap-2 overflow-hidden lg:mb-[22px]">
        {Array.from({ length: 14 }, (_, i) => (
          <Skeleton
            key={i}
            className="h-[33px] w-20 shrink-0 rounded-full lg:h-9"
          />
        ))}
      </div>
      <ProductGridSkeleton />
    </LoadingRegion>
  );
}
