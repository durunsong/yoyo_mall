import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <LoadingRegion className="container mx-auto min-h-screen px-4 py-8">
      <Skeleton className="mb-6 h-10 w-80 sm:h-5" />
      <div className="lg:flex lg:gap-8">
        <div className="lg:w-1/2 lg:shrink-0">
          <Skeleton className="aspect-square w-full" />
        </div>
        <div className="mt-8 flex-1 space-y-6 lg:mt-0">
          <div className="space-y-2">
            <Skeleton className="h-9 w-5/6" />
            <Skeleton className="h-5 w-44" />
          </div>
          <div className="space-y-2 border-t pt-6">
            <Skeleton className="h-10 w-40" />
            <Skeleton className="h-5 w-32" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-11" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <Skeleton className="h-11 w-36" />
          <div className="flex gap-4">
            <Skeleton className="h-12 flex-1" />
            <Skeleton className="h-12 flex-1" />
          </div>
          <Skeleton className="h-32" />
        </div>
      </div>
    </LoadingRegion>
  );
}
