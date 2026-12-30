import { Card } from '@/components/ui/card';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';

export function ShippingFieldsSkeleton() {
  return (
    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      {Array.from({ length: 11 }, (_, i) => (
        <div key={i} className={i < 2 ? 'sm:col-span-2' : undefined}>
          <Skeleton className="mb-1 h-5 w-24" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
      <Skeleton className="h-5 w-40 sm:col-span-2" />
    </div>
  );
}

export function CartSkeleton({ checkout = false }: { checkout?: boolean }) {
  return (
    <LoadingRegion className="container mx-auto px-4 py-8">
      <Skeleton className="h-9 w-48" />
      {checkout ? (
        <div className="mt-4 mb-8 flex justify-between gap-2">
          {[0, 1, 2].map(i => (
            <Skeleton key={i} className="h-10 w-28 rounded-full" />
          ))}
        </div>
      ) : (
        <Skeleton className="mt-2 mb-8 h-6 w-44" />
      )}
      <div className="grid gap-8 lg:grid-cols-3">
        <Card className="h-fit p-6 lg:col-span-2">
          <Skeleton className="mb-5 h-6 w-36" />
          {checkout ? <ShippingFieldsSkeleton /> : <CartItemRows />}
        </Card>
        <Card className="h-fit space-y-5 p-6">
          <Skeleton className="h-6 w-28" />
          {[0, 1, 2, 3].map(i => (
            <Skeleton key={i} className="h-5" />
          ))}
          <Skeleton className="h-11" />
        </Card>
      </div>
    </LoadingRegion>
  );
}

function CartItemRows() {
  return (
    <>
      {[0, 1, 2].map(i => (
        <div
          key={i}
          className="flex items-center gap-4 border-b py-4 last:border-0"
        >
          <Skeleton className="size-16 shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-8 w-24" />
          </div>
        </div>
      ))}
    </>
  );
}

export function CartItemsSkeleton() {
  return (
    <LoadingRegion className="px-3">
      <CartItemRows />
    </LoadingRegion>
  );
}
