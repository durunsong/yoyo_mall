import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  ListSearchSkeleton,
  LoadingRegion,
  Skeleton,
  TabsSkeleton,
} from '@/components/ui/skeleton';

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
        <Skeleton className="h-5 w-32" />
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
  orders = false,
}: {
  count: number;
  className: string;
  trend?: boolean;
  orders?: boolean;
}) {
  return (
    <div className={`grid gap-4 ${className}`}>
      {Array.from({ length: count }, (_, i) => (
        <Card key={i} className="@container min-w-0">
          <CardHeader
            className={`flex-row items-center justify-between gap-x-2 pb-2 ${orders ? 'space-y-0' : ''}`}
          >
            <Skeleton
              className={
                orders && i === count - 1
                  ? 'h-10 w-24 @min-[150px]:h-5'
                  : 'h-5 w-20'
              }
            />
            <Skeleton className="size-4 shrink-0" />
          </CardHeader>
          <CardContent>
            {orders && i === count - 1 ? (
              <Skeleton className="h-10.5 w-24 @min-[150px]:h-8" />
            ) : (
              <Skeleton className="h-8 w-1/2" />
            )}
            {trend && <Skeleton className="mt-1 h-5 w-3/4" />}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function DisclosureSkeleton() {
  return (
    <div className="bg-card rounded-lg border p-3">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="size-4 shrink-0" />
      </div>
    </div>
  );
}

function CommerceSkeleton() {
  return (
    <div className="min-w-0 space-y-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Skeleton className="h-7 w-24" />
          <Skeleton className="h-10 w-44 sm:h-5 sm:w-80" />
        </div>
        <Skeleton className="h-6 w-2/3" />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {[0, 1].map(i => (
          <div
            key={i}
            className="bg-card @container min-w-0 space-y-4 rounded-xl border p-4 sm:p-5"
          >
            <Skeleton className="h-7 w-16" />
            <div className="grid gap-2 @sm:grid-cols-3">
              {[0, 1, 2].map(j => (
                <div
                  key={j}
                  className="flex items-center justify-between gap-2 @sm:block"
                >
                  <Skeleton className="h-5 w-14" />
                  <Skeleton className="h-7 w-24" />
                </div>
              ))}
            </div>
            <Skeleton className="h-6 w-3/4" />
            <div className="flex min-h-12 items-center border-t pt-1">
              <Skeleton className="h-5 w-40" />
            </div>
          </div>
        ))}
      </div>
      <div className="bg-card divide-y rounded-xl border">
        {[0, 1].map(i => (
          <div key={i} className="flex min-h-13 items-center px-3 py-1 sm:px-4">
            <Skeleton className="h-5 w-44" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <Heading action="w-32" />
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map(i => (
          <div
            key={i}
            className="bg-card flex items-center justify-between gap-2 rounded-xl border px-5 py-4"
          >
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-8 w-10" />
          </div>
        ))}
      </div>
      <CommerceSkeleton />
      <Metrics count={3} className="md:grid-cols-3" trend />
      <div className="grid gap-6 md:grid-cols-2">
        {[0, 1].map(i => (
          <Panel key={i}>
            <Skeleton className="h-64" />
          </Panel>
        ))}
      </div>
    </LoadingRegion>
  );
}

export function AnalyticsSkeleton({
  resultsOnly = false,
}: {
  resultsOnly?: boolean;
}) {
  return (
    <LoadingRegion className="space-y-6">
      {!resultsOnly && <Heading action="w-full sm:w-[180px]" />}
      <CommerceSkeleton />
      <div className="space-y-3 rounded-lg border p-4">
        <Skeleton className="h-7 w-40" />
        <div className="flex flex-wrap gap-3">
          <Skeleton className="h-10 w-40" />
          <Skeleton className="h-10 w-32" />
          <Skeleton className="h-5 w-56 self-center" />
        </div>
      </div>
      <Metrics count={3} className="md:grid-cols-3" trend />
      <Metrics count={3} className="md:grid-cols-3" />
    </LoadingRegion>
  );
}

export function TableRowsSkeleton({
  cols,
  rows = 5,
  media,
  selectable = false,
  header = true,
}: {
  cols: number;
  rows?: number;
  media?: 'product' | 'avatar';
  selectable?: boolean;
  header?: boolean;
}) {
  const rowHeight = media === 'avatar' ? 'h-18' : media ? 'h-20' : 'h-16';
  const mediaColumn = selectable ? 1 : 0;
  return (
    <div className="overflow-hidden rounded-md border">
      {Array.from({ length: rows + Number(header) }, (_, i) => {
        const head = header && i === 0;
        return (
          <div
            key={i}
            className={`flex items-center gap-4 border-b px-4 last:border-0 ${media ? 'min-w-md' : ''} ${head ? 'bg-muted/40 h-12' : rowHeight}`}
          >
            {Array.from({ length: cols }, (_, j) => {
              if (selectable && j === 0)
                return <Skeleton key={j} className="size-4 shrink-0" />;
              if (media && j === mediaColumn)
                return (
                  <div
                    key={j}
                    className="flex min-w-0 flex-[2] items-center gap-3"
                  >
                    {head ? (
                      <Skeleton className="h-4 w-2/3" />
                    ) : (
                      <>
                        <Skeleton
                          className={
                            media === 'avatar'
                              ? 'size-10 shrink-0 rounded-full'
                              : 'size-12 shrink-0'
                          }
                        />
                        <div className="min-w-0 flex-1 space-y-2">
                          <Skeleton className="h-4 w-2/3" />
                          <Skeleton className="h-3" />
                        </div>
                      </>
                    )}
                  </div>
                );
              return (
                <div key={j} className="min-w-0 flex-1">
                  <Skeleton className={head ? 'h-4 w-2/3' : 'h-4 w-full'} />
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

export function ProductsTableSkeleton() {
  return (
    <div className="max-h-[calc(45vh+3rem)] overflow-hidden">
      <TableRowsSkeleton rows={8} cols={8} selectable media="product" />
    </div>
  );
}

function ManagementTable({
  children,
  filters,
  action = false,
  spacing = 'mb-4',
}: React.PropsWithChildren<{
  filters: React.ReactNode;
  action?: boolean;
  spacing?: string;
}>) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className={action ? 'space-y-1' : 'space-y-1.5'}>
            <Skeleton className="h-5 w-24" />
            <Skeleton className={action ? 'h-4 w-40' : 'h-5 w-40'} />
          </div>
          {action && <Skeleton className="h-10 w-28" />}
        </div>
      </CardHeader>
      <CardContent>
        <div className={`flex flex-wrap items-center gap-3 ${spacing}`}>
          <ListSearchSkeleton />
          {filters}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

export function CategoryTreeSkeleton() {
  return (
    <Card className="overflow-hidden lg:h-[calc(100vh-95px)]">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-4 w-24" />
          </div>
          <Skeleton className="h-8 w-16" />
        </div>
        <Skeleton className="mt-3 h-8 max-w-md" />
      </CardHeader>
      <CardContent className="flex flex-col gap-2 px-4 pb-3">
        {[0, 1, 2].map(i => (
          <div
            key={i}
            className="flex items-center gap-3 rounded-xl border px-2 py-3 max-lg:last:hidden md:px-3"
          >
            <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <Skeleton className="h-5 w-20" />
              <Skeleton className="h-4 w-28" />
            </div>
            <div className="flex gap-1 md:invisible">
              <Skeleton className="size-6" />
              <Skeleton className="size-6" />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function ProductsPageSkeleton() {
  return (
    <LoadingRegion className="grid gap-4 lg:grid-cols-[minmax(200px,240px)_1fr] xl:grid-cols-[minmax(220px,280px)_1fr]">
      <CategoryTreeSkeleton />
      <div className="min-w-0 space-y-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-1">
            <Skeleton className="h-7 w-24" />
            <Skeleton className="h-6 w-80" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {[0, 1, 2].map(i => (
              <Skeleton key={i} className="h-10 w-28" />
            ))}
          </div>
        </div>
        <div className="grid gap-2 md:grid-cols-3">
          {[0, 1, 2].map(i => (
            <Card key={i} className="space-y-3 p-3 pb-2">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-5 w-12" />
            </Card>
          ))}
        </div>
        <ManagementTable
          filters={
            <>
              <Skeleton className="h-10 max-w-[200px] flex-[1_1_8rem]" />
              <Skeleton className="h-10 max-w-40 flex-[1_1_7rem]" />
            </>
          }
        >
          <ProductsTableSkeleton />
        </ManagementTable>
      </div>
    </LoadingRegion>
  );
}

export function OrdersPageSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <Heading />
      <Metrics orders count={5} className="md:grid-cols-2 lg:grid-cols-5" />
      <ManagementTable
        filters={
          <>
            <Skeleton className="h-10 max-w-[180px] flex-[1_1_7rem]" />
            <Skeleton className="h-10 w-[106px]" />
          </>
        }
      >
        <TableRowsSkeleton rows={8} cols={7} selectable />
      </ManagementTable>
    </LoadingRegion>
  );
}

export function UserManagementSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <Heading />
      <div className="bg-card rounded-lg border p-4">
        <div className="flex min-h-11 items-center">
          <Skeleton className="h-6 w-36" />
        </div>
      </div>
      <Metrics count={4} className="md:grid-cols-4" />
      <ManagementTable
        action
        spacing="mb-6"
        filters={
          <>
            <Skeleton className="h-10 max-w-40 flex-[1_1_7rem]" />
            <Skeleton className="h-10 max-w-40 flex-[1_1_7rem]" />
          </>
        }
      >
        <TableRowsSkeleton cols={5} media="avatar" />
      </ManagementTable>
    </LoadingRegion>
  );
}

export function SettingsSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <div className="border-b pb-5">
        <Heading />
      </div>
      <TabsSkeleton
        count={6}
        className="grid w-full grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 [&>*]:w-full"
      />
      <div>
        <Skeleton className="mb-4 h-9 w-36" />
        <Panel description>
          <div className="grid max-w-4xl gap-4">
            <div className="max-w-md">
              <FieldSkeleton />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-20" />
            </div>
            <div className="max-w-2xl">
              <FieldSkeleton />
            </div>
            <FormFields />
          </div>
        </Panel>
      </div>
    </LoadingRegion>
  );
}

export function OrderDetailSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <Heading back action="w-40" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Panel description>
            <TableRowsSkeleton rows={2} cols={4} media="product" />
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
      <Heading action="w-36" />
      <Panel description>
        <TabsSkeleton count={2} className="mb-4 [&>*]:w-14" />
        {Array.from({ length: 5 }, (_, i) => (
          <div
            key={i}
            className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 rounded-lg border p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-4"
          >
            <Skeleton className="mt-1 size-5 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-4 w-24" />
            </div>
            <Skeleton className="col-start-2 size-8 justify-self-end sm:col-start-auto" />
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
      <DisclosureSkeleton />
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-10 w-32" />
        <Skeleton className="h-5 w-96" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Panel description>
            {[0, 1, 2, 3].map(i => (
              <div
                key={i}
                className="flex items-center gap-1.5 rounded-lg border p-2 sm:gap-3 sm:p-4"
              >
                <Skeleton className="size-5" />
                <Skeleton className="size-4" />
                <div className="min-w-0 flex-1">
                  <Skeleton className="h-6 w-32" />
                  <Skeleton className="h-4 w-16" />
                </div>
                <Skeleton className="h-6 w-10 rounded-full" />
                <Skeleton className="size-9" />
                <Skeleton className="size-9" />
              </div>
            ))}
          </Panel>
        </div>
        <div>
          <Panel>
            {[0, 1, 2, 3].map(i => (
              <Skeleton key={i} className="h-10" />
            ))}
          </Panel>
        </div>
      </div>
    </LoadingRegion>
  );
}

export function BannersSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <Heading action="w-60" back />
      <Card>
        <CardHeader>
          <DisclosureSkeleton />
          <Skeleton className="h-5 w-36" />
        </CardHeader>
        <CardContent className="space-y-3 px-3 sm:px-6">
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
              <Skeleton className="h-9 w-20" />
              <Skeleton className="h-9 w-14" />
              <Skeleton className="h-6 w-10 rounded-full" />
              <Skeleton className="size-9" />
            </div>
          ))}
        </CardContent>
      </Card>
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
      <div className="space-y-3 rounded-lg border p-4">
        <Skeleton className="h-6 w-44" />
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-32" />
      </div>
      <StorePageSkeleton />
      <DisclosureSkeleton />
      <TabsSkeleton
        count={3}
        className="grid w-full grid-cols-3 [&>*]:w-full"
      />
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

export function FieldSkeleton() {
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

export function FormFields({
  count = 4,
  className = 'grid gap-4 sm:grid-cols-2',
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div className={className}>
      {Array.from({ length: count }, (_, i) => (
        <FieldSkeleton key={i} />
      ))}
    </div>
  );
}

export function StorePageSkeleton() {
  return (
    <div className="space-y-4 rounded-lg border p-4">
      <Skeleton className="h-6 w-44" />
      <Skeleton className="h-5 w-3/4" />
      <FieldSkeleton />
      <FormFields count={3} className="grid max-w-5xl gap-3 sm:grid-cols-3" />
      <Skeleton className="h-10 max-w-2xl" />
      <Skeleton className="h-32" />
    </div>
  );
}

export function SettingsSectionSkeleton({ children }: React.PropsWithChildren) {
  return (
    <LoadingRegion className="space-y-4 border-t pt-5">
      <Skeleton className="h-7 w-40" />
      <Skeleton className="h-5 w-3/4" />
      {children}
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

export function AudienceSkeleton() {
  return (
    <div className="space-y-3 rounded-lg border p-4">
      <Skeleton className="h-7 w-52" />
      <Skeleton className="h-6 w-2/3" />
      <Skeleton className="h-10 w-52" />
      <div className="max-w-4xl">
        <FormFields />
      </div>
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-10 w-28" />
        <Skeleton className="h-10 w-28" />
      </div>
    </div>
  );
}

export function NewsletterSkeleton() {
  return (
    <LoadingRegion className="space-y-6">
      <Heading />
      <AudienceSkeleton />
      <Metrics count={4} className="md:grid-cols-4" />
      <TabsSkeleton count={2} className="[&>*]:w-24" />
      <ManagementTable action filters={<Skeleton className="h-10 w-40" />}>
        <TableRowsSkeleton cols={5} />
      </ManagementTable>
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
          <div className="flex flex-wrap gap-3">
            {Array.from({ length: 7 }, (_, i) => (
              <Skeleton key={i} className="h-5 w-32" />
            ))}
          </div>
          <DisclosureSkeleton />
          <DisclosureSkeleton />
          <DisclosureSkeleton />
          <DisclosureSkeleton />
          <div className="grid grid-cols-1 items-end gap-4 @xs:grid-cols-2 @4xl:grid-cols-[9rem_12rem_minmax(0,28rem)_10rem_max-content]">
            <FieldSkeleton />
            <FieldSkeleton />
            <FieldSkeleton />
            <FieldSkeleton />
            <Skeleton className="h-10 w-28" />
          </div>
          <DisclosureSkeleton />
          <DisclosureSkeleton />
        </>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-5">
        <div className="space-y-1">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-9 w-28" />
        </div>
        <Skeleton className="h-5 w-52" />
      </div>
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-6 w-32" />
      <div className="bg-card divide-y rounded-lg border">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 px-3 py-3 sm:px-4">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1">
                <Skeleton className="mb-1 h-4 w-32" />
                <Skeleton className="h-5 w-3/4" />
              </div>
              <Skeleton className="h-4 w-20" />
            </div>
            <Skeleton className="size-4 shrink-0" />
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}
