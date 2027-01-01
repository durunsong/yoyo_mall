import {
  LoadingRegion,
  ProductGridSkeleton,
  Skeleton,
} from '@/components/ui/skeleton';

export default function HomeSkeleton() {
  return (
    <LoadingRegion className="mx-auto max-w-7xl px-4 pt-4 pb-12 sm:px-6 sm:pt-6 lg:px-8">
      <Skeleton className="h-[196px] rounded-[17px] sm:h-[300px] lg:h-[354px]" />
      <div className="mx-auto mt-5 flex max-w-[825px] justify-between">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex w-[18%] flex-col items-center gap-2">
            <Skeleton className="size-[54px] rounded-full max-[355px]:size-11 sm:size-20" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        ))}
      </div>
      <Skeleton className="mt-6 mb-4 h-6 w-32" />
      <ProductGridSkeleton
        count={4}
        className="grid grid-cols-2 gap-x-3 gap-y-5 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4"
      />
    </LoadingRegion>
  );
}
