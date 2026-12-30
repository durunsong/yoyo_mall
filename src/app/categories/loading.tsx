import { Card } from '@/components/ui/card';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <LoadingRegion className="container mx-auto min-h-screen px-4 py-8">
      <Skeleton className="mb-2 h-3 w-24" />
      <div className="mb-3 space-y-2 py-1">
        <Skeleton className="h-7 w-full sm:w-2/3" />
        <Skeleton className="h-7 w-4/5 sm:hidden" />
      </div>
      <Skeleton className="mb-8 h-6 w-2/3" />
      <div className="grid gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {Array.from({ length: 10 }, (_, i) => (
          <Card key={i} className="p-6">
            <Skeleton className="mb-4 size-16 rounded-lg" />
            <Skeleton className="mb-2 h-7 w-2/3" />
            <Skeleton className="mb-4 h-4" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </Card>
        ))}
      </div>
    </LoadingRegion>
  );
}
