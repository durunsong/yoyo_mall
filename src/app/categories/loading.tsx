import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <LoadingRegion className="mx-auto max-w-7xl px-4 pt-4 pb-12 sm:px-6 sm:pt-7 lg:px-8">
      <Skeleton className="mb-6 h-7 w-40" />
      <div className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-5 sm:gap-5 lg:grid-cols-6 xl:grid-cols-7">
        {Array.from({ length: 14 }, (_, i) => (
          <div key={i}>
            <Skeleton className="aspect-[1.11] rounded-xl lg:aspect-square" />
            <Skeleton className="mt-2 h-4 w-2/3" />
            <Skeleton className="mt-1 h-3 w-1/2" />
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}
