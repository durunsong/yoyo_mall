import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';

// A neutral fallback for redirects and routes without a data-dependent shell.
export default function Loading() {
  return (
    <LoadingRegion className="min-h-[60vh]">
      <Skeleton className="h-1 w-full rounded-none" />
    </LoadingRegion>
  );
}
