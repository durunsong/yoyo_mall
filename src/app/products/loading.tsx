import { Card } from '@/components/ui/card';
import {
  LoadingRegion,
  ProductGridSkeleton,
  Skeleton,
} from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <LoadingRegion className="container mx-auto px-4 py-8">
      <Skeleton className="mb-2 h-9 w-44" />
      <Skeleton className="mb-6 h-6 w-72" />
      <Card className="mb-6 space-y-4 p-6">
        <div className="flex flex-wrap items-end gap-3">
          <Skeleton className="h-10 w-full md:max-w-md" />
          {[0, 1].map(i => (
            <div key={i} className="w-28 space-y-1">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-10" />
            </div>
          ))}
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-10 w-56" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="size-4" />
          <Skeleton className="h-9 w-14 rounded-full" />
          {[0, 1, 2, 3].map(i => (
            <Skeleton key={i} className="h-9 w-24 rounded-full sm:w-28" />
          ))}
        </div>
      </Card>
      <Skeleton className="mb-4 h-5 w-32" />
      <ProductGridSkeleton />
    </LoadingRegion>
  );
}
