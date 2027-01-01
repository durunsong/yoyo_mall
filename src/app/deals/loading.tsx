import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  ShopPageSkeleton,
  ProductGridSkeleton,
  Skeleton,
} from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <ShopPageSkeleton>
      <Skeleton className="mb-8 h-[164px] rounded-lg sm:h-[136px]" />
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map(i => (
          <Card key={i}>
            <CardHeader className="pb-3">
              <Skeleton className="h-5 w-28" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-4 w-36" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="p-6">
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-6 w-56" />
          </div>
          <Skeleton className="h-10 w-32" />
        </div>
        <ProductGridSkeleton />
      </Card>
    </ShopPageSkeleton>
  );
}
