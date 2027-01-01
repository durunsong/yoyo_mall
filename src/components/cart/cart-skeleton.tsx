import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  LoadingRegion,
  ShopPageSkeleton,
  Skeleton,
} from '@/components/ui/skeleton';

export function ShippingFieldsSkeleton() {
  return (
    <div className="grid max-w-4xl min-w-0 gap-4 sm:grid-cols-2">
      {Array.from({ length: 11 }, (_, i) => (
        <div key={i} className={i < 2 ? 'sm:col-span-2' : undefined}>
          <Skeleton className="mb-1 h-5 w-24" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
      <Skeleton className="h-6 w-40 sm:col-span-2" />
      <Skeleton className="h-5 w-24" />
      <Skeleton className="h-10" />
    </div>
  );
}

export function CartSkeleton({
  checkout = false,
}: {
  checkout?: boolean | 'resume';
}) {
  return (
    <ShopPageSkeleton>
      <Skeleton className="h-9 w-48" />
      {checkout ? (
        <div className="mt-4 mb-8 flex justify-between gap-2">
          {[0, 1, 2].map(i => (
            <div key={i} className="flex min-w-0 items-center gap-2">
              <Skeleton className="size-10 shrink-0 rounded-full" />
              <Skeleton className="h-6 w-16" />
            </div>
          ))}
        </div>
      ) : (
        <Skeleton className="mt-2 mb-8 h-6 w-44" />
      )}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {checkout ? (
            <Card>
              <CardHeader>
                <Skeleton className="h-5 w-36" />
              </CardHeader>
              <CardContent className="space-y-4">
                {checkout === 'resume' ? (
                  <div className="space-y-2">
                    <Skeleton className="h-6 w-2/3" />
                    <Skeleton className="h-6 w-44" />
                    <Skeleton className="h-6 w-4/5" />
                    <Skeleton className="h-6 w-1/2" />
                    <Skeleton className="h-6 w-48" />
                    <Skeleton className="h-10 w-36" />
                  </div>
                ) : (
                  <ShippingFieldsSkeleton />
                )}
                <Skeleton className="h-11 w-full" />
              </CardContent>
            </Card>
          ) : (
            <>
              <Card className="space-y-4 p-6">
                <CartItemRows />
              </Card>
              <Skeleton className="mt-4 h-10 w-32" />
            </>
          )}
        </div>
        <div className="space-y-4">
          {!checkout && (
            <Card>
              <CardHeader>
                <Skeleton className="h-7 w-28" />
              </CardHeader>
              <CardContent className="flex max-w-md gap-2">
                <Skeleton className="h-10 flex-1" />
                <Skeleton className="h-10 w-16" />
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <Skeleton className={checkout ? 'h-5 w-28' : 'h-7 w-28'} />
            </CardHeader>
            <CardContent className={checkout ? 'space-y-4' : 'space-y-3'}>
              {checkout && (
                <div className="flex items-center gap-3">
                  <Skeleton className="size-16" />
                  <Skeleton className="h-5 flex-1" />
                </div>
              )}
              {[0, 1, 2, 3].map(i => (
                <div key={i} className="flex justify-between gap-3">
                  <Skeleton className="h-6 w-20" />
                  <Skeleton className="h-6 w-16" />
                </div>
              ))}
              {!checkout && <Skeleton className="h-11" />}
            </CardContent>
          </Card>
        </div>
      </div>
    </ShopPageSkeleton>
  );
}

function CartItemRows({ compact = false }: { compact?: boolean }) {
  return (
    <>
      {[0, 1, 2].map(i => (
        <div
          key={i}
          className={
            compact
              ? 'flex gap-3 border-b py-4 last:border-0'
              : 'flex gap-4 border-b pb-4'
          }
        >
          <Skeleton
            className={
              compact ? 'size-18 shrink-0' : 'size-24 shrink-0 rounded-lg'
            }
          />
          <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
            <Skeleton className="h-5 w-3/4" />
            {!compact && <Skeleton className="h-4 w-1/3" />}
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-8 w-24" />
              <Skeleton className="h-5 w-14" />
            </div>
          </div>
        </div>
      ))}
    </>
  );
}

export function CartItemsSkeleton({ preview = false }: { preview?: boolean }) {
  if (preview)
    return (
      <LoadingRegion>
        <div className="max-h-80 divide-y overflow-hidden">
          {[0, 1, 2].map(i => (
            <div key={i} className="flex gap-3 py-3 first:pt-0 last:pb-0">
              <Skeleton className="size-20 shrink-0 rounded-xl" />
              <div className="flex min-w-0 flex-1 flex-col justify-between">
                <Skeleton className="h-5 w-3/4" />
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-7 w-20" />
                  <Skeleton className="h-5 w-14" />
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 space-y-2 border-t pt-4">
          <Skeleton className="h-5" />
          <Skeleton className="h-7" />
        </div>
        <Skeleton className="mt-4 h-10 w-full rounded-full" />
      </LoadingRegion>
    );
  return (
    <LoadingRegion className="space-y-1 px-6 py-4">
      <CartItemRows compact />
    </LoadingRegion>
  );
}
