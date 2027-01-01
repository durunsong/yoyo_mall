import {
  LoadingRegion,
  ProductGridSkeleton,
  Skeleton,
} from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <LoadingRegion className="mx-auto max-w-7xl px-4 pt-4 pb-12 sm:px-6 sm:pt-7 lg:px-8">
      <Skeleton className="mb-3 h-7 w-32" />
      <Skeleton className="h-24 rounded-[14px]" />
      <Skeleton className="my-4 h-6 w-40" />
      <ProductGridSkeleton className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4" />
    </LoadingRegion>
  );
}
