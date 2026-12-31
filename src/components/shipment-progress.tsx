'use client';
import { ArrowUpRight } from 'lucide-react';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { trackingLink, type ProgressEvent } from '@/lib/shipment-tracking';
export function ShipmentProgress({
  shipment,
}: {
  shipment: {
    events?: ProgressEvent[];
    carrier?: string | null;
    trackingNumber?: string | null;
  };
}) {
  const { t, locale } = useStaticTranslations('orders');
  const link = trackingLink(shipment.carrier, shipment.trackingNumber);
  if (!link && !shipment.events?.length) return null;
  return (
    <div className="w-full space-y-1 text-sm" data-testid="shipment-events">
      {link && (
        <a
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 font-medium hover:underline"
          href={link}
        >
          {t('detail.track')}
          <ArrowUpRight aria-hidden="true" className="size-4" />
        </a>
      )}
      <ol className="ms-1.5 border-s">
        {shipment.events?.map(e => (
          <li
            key={e.occurredAt + e.stage}
            className="relative ps-4 pb-4 last:pb-0"
          >
            <span
              aria-hidden="true"
              className="bg-muted-foreground absolute -start-[4.5px] top-1.5 size-2 rounded-full"
            />
            {t(`detail.shipmentStatus.${e.stage.toLowerCase()}`)} ·{' '}
            {t('detail.manual')}
            <time
              className="text-muted-foreground mt-0.5 block text-xs tabular-nums"
              dateTime={e.occurredAt}
            >
              {new Date(e.occurredAt).toLocaleString(locale)}
            </time>{' '}
            {!e.applied && t('detail.late')}
          </li>
        ))}
      </ol>
    </div>
  );
}
