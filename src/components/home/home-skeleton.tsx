import {
  LoadingRegion,
  ProductGridSkeleton,
  Skeleton,
} from '@/components/ui/skeleton';

export default function HomeSkeleton() {
  return (
    <LoadingRegion className="mx-auto max-w-[1440px] px-4 pt-4 pb-16 sm:px-6 sm:pt-6 md:pr-24 xl:pl-24">
      <div className="bg-card grid overflow-hidden rounded-3xl md:grid-cols-[46%_54%]">
        <Skeleton className="aspect-[16/10] min-h-44 rounded-none md:order-last md:aspect-auto md:min-h-[clamp(20rem,32vw,30rem)]" />
        <div className="flex min-h-[18.25rem] flex-col justify-between gap-5 p-6 sm:p-9 md:min-h-0 md:p-6 lg:p-[clamp(1.5rem,3.5vw,4rem)]">
          <Skeleton className="h-6 w-32" />
          <div className="space-y-3">
            <Skeleton className="h-8 w-5/6 lg:h-12" />
            <Skeleton className="h-8 w-3/5 lg:h-12" />
            <Skeleton className="mt-5 h-12 w-40 rounded-full" />
          </div>
          <Skeleton className="h-6 w-28" />
        </div>
      </div>
      <div className="grid grid-cols-3 items-center gap-2 border-b py-5 sm:flex sm:py-6">
        <Skeleton className="mr-4 hidden h-6 w-28 lg:block" />
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full rounded-full sm:w-24" />
        ))}
      </div>
      <div className="mt-9 mb-5 flex items-center justify-between gap-3 sm:mt-12">
        <Skeleton className="h-9 w-1/3" />
        <Skeleton className="h-6 w-20" />
      </div>
      <ProductGridSkeleton
        count={4}
        className="grid gap-x-3 gap-y-6 min-[360px]:grid-cols-2 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4"
      />
    </LoadingRegion>
  );
}
