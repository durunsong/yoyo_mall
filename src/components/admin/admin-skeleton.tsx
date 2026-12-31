import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';

function Heading({
  action,
  back = false,
}: {
  action?: string;
  back?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {back && <Skeleton className="size-10 shrink-0" />}
        <div className="min-w-0 space-y-1">
          <Skeleton className="h-9 w-36" />
          <Skeleton className="h-6 w-56" />
        </div>
      </div>
      {action && <Skeleton className={`h-10 ${action}`} />}
    </div>
  );
}

function Panel({
  children,
  description = false,
}: React.PropsWithChildren<{ description?: boolean }>) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <Skeleton className="h-6 w-32" />
        {description && <Skeleton className="h-5 w-48" />}
      </CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  );
}

function Metrics({
  count,
  className,
  trend = false,
}: {
  count: number;
  className: string;
  trend?: boolean;
}) {
  return (
    <div className={`grid gap-4 ${className}`}>
      {Array.from({ length: count }, (_, i) => (
        <Card key={i} className="px-4 pt-4 pb-6">
          <div className="mb-2 flex items-center justify-between gap-2">
            <Skeleton className="h-5 w-20" />
            <Skeleton className="size-4 shrink-0" />
          </div>
          <Skeleton className="ml-2 h-8 w-1/2" />
          {trend && <Skeleton className="mt-1 ml-2 h-5 w-3/4" />}
        </Card>
      ))}
    </div>
  );
}

// Both reports begin with the currency breakdown, followed by three-column metrics.
export function DashboardSkeleton({
  analytics = false,
}: {
  analytics?: boolean;
}) {
  return (
    <LoadingRegion className="space-y-6">
      <Heading action={analytics ? 'w-full sm:w-[180px]' : 'w-32'} />
      {!analytics && (
        <div className="grid gap-2 sm:grid-cols-3">
          {[0, 1, 2].map(i => <Skeleton key={i} className="h-14" />)}
        </div>
      )}
      <div className="space-y-3">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-5 w-2/3" />
        <div className="grid gap-4 xl:grid-cols-2">
          {[0, 1].map(i => (
            <Card key={i} className="space-y-4 rounded-xl p-5">
              <Skeleton className="h-7 w-16" />
              <div className="grid grid-cols-3 gap-2">
                {[0, 1, 2].map(j => (
                  <Skeleton key={j} className="h-12" />
                ))}
              </div>
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-5 w-1/3" />
            </Card>
          ))}
        </div>
      </div>
      <Metrics count={3} className="md:grid-cols-3" trend />
      <Metrics count={3} className="md:grid-cols-3" />
    </LoadingRegion>
  );
}

export function AnalyticsSkeleton() {
  return <DashboardSkeleton analytics />;
}

export function TableRowsSkeleton({
  cols,
  rows = 5,
  media = false,
  header = true,
}: {
  cols: number;
  rows?: number;
  media?: boolean;
  header?: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-md border">
      {Array.from({ length: rows + Number(header) }, (_, i) => {
        const head = header && i === 0;
        return (
          <div
            key={i}
            className={`flex items-center gap-4 border-b px-4 last:border-0 ${head ? 'bg-muted/40 h-12' : media ? 'h-20' : 'h-16'}`}
          >
            {Array.from({ length: cols }, (_, j) => (
              <div key={j} className="flex min-w-0 flex-1 items-center gap-2">
                {!head && media && j === 1 && (
                  <Skeleton className="hidden size-10 shrink-0 xl:block" />
                )}
                <Skeleton className={head ? 'h-4 w-2/3' : 'h-4 w-full'} />
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function ManagementTable({
  cols,
  filters,
  media,
}: {
  cols: number;
  filters: number;
  media?: boolean;
}) {
  return (
    <Panel description>
      <div className="flex flex-wrap items-center gap-3">
        <Skeleton className="h-10 min-w-0 max-w-md flex-[1_1_18rem]" />
        {Array.from({ length: filters }, (_, i) => (
          <Skeleton key={i} className="h-10 max-w-40 flex-[1_1_7rem]" />
        ))}
      </div>
      <TableRowsSkeleton rows={8} cols={cols} media={media} />
    </Panel>
  );
}

export function ProductsPageSkeleton() {
  return (
    <LoadingRegion className="grid gap-4 lg:grid-cols-[minmax(200px,240px)_1fr] xl:grid-cols-[minmax(220px,280px)_1fr]">
      <Card className="space-y-3 overflow-hidden p-4 lg:h-[calc(100vh-95px)]">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <Skeleton className="h-6 w-20" />
            <Skeleton className="h-4 w-24" />
          </div>
          <Skeleton className="h-8 w-16" />
        </div>
        <Skeleton className="h-10 max-w-md" />
        {[0, 1, 2, 3].map(i => (
          <Skeleton key={i} className="h-11" />
        ))}
      </Card>
      <div className="min-w-0 space-y-5">
        <Heading action="w-52" />
        <div className="grid gap-2 md:grid-cols-3">
          {[0, 1, 2].map(i => (
            <Card key={i} className="space-y-2 p-3">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-5 w-12" />
            </Card>
          ))}
        </div>
        <ManagementTable cols={8} filters={2} media />
      </div>
    </LoadingRegion>
  );
}

export function OrdersPageSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <Heading />
      <Metrics count={5} className="md:grid-cols-2 lg:grid-cols-5" />
      <ManagementTable cols={7} filters={1} />
    </LoadingRegion>
  );
}

export function UserManagementSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <Heading />
      <Metrics count={4} className="md:grid-cols-4" />
      <ManagementTable cols={5} filters={2} />
    </LoadingRegion>
  );
}

export function SettingsSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <div className="border-b pb-5">
        <Heading />
      </div>
      <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-10" />
        ))}
      </div>
      <Panel description>
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className={i === 2 ? 'h-24' : 'h-10'} />
          </div>
        ))}
      </Panel>
    </LoadingRegion>
  );
}

export function OrderDetailSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <Heading back action="w-40" />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Panel>
            <TableRowsSkeleton rows={2} cols={4} media />
            <Skeleton className="ml-auto h-16 w-44" />
          </Panel>
          <Panel>
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-6 w-1/2" />
          </Panel>
        </div>
        <div className="space-y-6">
          {[0, 1].map(i => (
            <Panel key={i}>
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-5" />
            </Panel>
          ))}
        </div>
      </div>
    </LoadingRegion>
  );
}

export function AdminNotificationsSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <Heading action="w-48" />
      <Panel description>
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex gap-4 rounded-lg border p-4">
            <Skeleton className="mt-1 size-5 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-4 w-24" />
            </div>
            <Skeleton className="size-8 shrink-0" />
          </div>
        ))}
      </Panel>
    </LoadingRegion>
  );
}

export function HomeConfigSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <Heading action="w-52" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0">
          <Panel description>
            {[0, 1, 2, 3].map(i => (
              <div
                key={i}
                className="flex items-center gap-3 rounded-lg border p-4"
              >
                <Skeleton className="size-6" />
                <Skeleton className="h-6 flex-1" />
                <Skeleton className="h-6 w-12 rounded-full" />
              </div>
            ))}
          </Panel>
        </div>
        <div>
          <Panel description>
            <div className="-mx-2 flex flex-wrap gap-2">
              {[0, 1, 2, 3, 4, 5].map(i => (
                <Skeleton key={i} className="h-10 w-30 max-w-full" />
              ))}
            </div>
            <Skeleton className="h-10 w-3/4" />
          </Panel>
        </div>
      </div>
    </LoadingRegion>
  );
}

export function BannersSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <Heading action="w-32" back />
      <Panel description>
        {[0, 1, 2].map(i => (
          <div
            key={i}
            className="flex flex-wrap items-center gap-2 rounded-lg border p-3 sm:flex-nowrap sm:gap-3 sm:p-4"
          >
            <Skeleton className="size-5" />
            <Skeleton className="h-12 w-20 sm:h-20 sm:w-32" />
            <div className="min-w-0 flex-1 basis-1/3 space-y-2 sm:basis-0">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-48" />
            </div>
            <Skeleton className="h-6 w-12 rounded-full" />
            <Skeleton className="size-8" />
          </div>
        ))}
      </Panel>
    </LoadingRegion>
  );
}

export function FooterConfigSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <Heading action="w-28" />
      <div className="space-y-3 rounded-lg border p-4">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="h-5 w-3/4" />
      </div>
      <Panel description>
        <FormFields />
      </Panel>
      <Panel description>
        <FormFields />
      </Panel>
      <div className="grid grid-cols-3 gap-1">
        {[0, 1, 2].map(i => (
          <Skeleton key={i} className="h-10" />
        ))}
      </div>
      <Panel description>
        {[0, 1, 2].map(i => (
          <div
            key={i}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
          >
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-9 w-24" />
          </div>
        ))}
      </Panel>
    </LoadingRegion>
  );
}

function FieldSkeleton() {
  return (
    <div className="min-w-0 space-y-1">
      <Skeleton className="h-5 w-24" />
      <Skeleton className="h-10" />
    </div>
  );
}

export function EmailSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <Skeleton className="h-8 w-36" />
      <Skeleton className="h-6 w-3/4" />
      <div className="grid gap-4 sm:grid-cols-2">
        <FieldSkeleton />
        <FieldSkeleton />
        <Skeleton className="h-6 w-2/3 sm:col-span-2" />
        {[0, 1].map(i => (
          <div key={i} className="min-w-0 space-y-3">
            <Skeleton className="h-5 w-20" />
            <div className="max-w-md">
              <FieldSkeleton />
            </div>
            <Skeleton className="h-72" />
          </div>
        ))}
        <Skeleton className="h-10" />
      </div>
    </LoadingRegion>
  );
}

function FormFields() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {[0, 1, 2, 3].map(i => (
        <FieldSkeleton key={i} />
      ))}
    </div>
  );
}

export function AdminFormSkeleton() {
  return (
    <LoadingRegion className="space-y-4 rounded-lg border p-4">
      <Skeleton className="h-6 w-40" />
      <FormFields />
    </LoadingRegion>
  );
}

export function PromotionsSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <Skeleton className="h-8 w-36" />
      <Skeleton className="h-6 w-3/4" />
      <Skeleton className="h-10 w-60" />
      <div className="max-w-4xl space-y-4">
        <FormFields />
        <FormFields />
        <Skeleton className="h-32" />
      </div>
    </LoadingRegion>
  );
}

export function NewsletterSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <Heading />
      <Panel>
        <FormFields />
      </Panel>
      <Metrics count={4} className="md:grid-cols-4" />
      <Skeleton className="h-10 w-60" />
      <ManagementTable cols={5} filters={1} />
    </LoadingRegion>
  );
}

export function TranslationsSkeleton({
  resultsOnly = false,
}: {
  resultsOnly?: boolean;
}) {
  return (
    <LoadingRegion className="@container space-y-6">
      {!resultsOnly && (
        <>
          <Skeleton className="h-8 w-36" />
          <div className="grid items-end gap-4 @xs:grid-cols-2 @2xl:grid-cols-[10rem_minmax(0,28rem)_11rem_max-content]">
            <FieldSkeleton />
            <FieldSkeleton />
            <FieldSkeleton />
            <Skeleton className="h-10 w-28" />
          </div>
          <Skeleton className="h-12" />
          <Skeleton className="h-14" />
        </>
      )}
      <div className="space-y-2 rounded-lg border p-5">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-9 w-28" />
      </div>
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-6 w-32" />
      <TableRowsSkeleton cols={2} header={false} />
    </LoadingRegion>
  );
}
