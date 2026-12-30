'use client';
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
          className="underline"
          href={link}
        >
          {t('detail.track')}
        </a>
      )}
      <ol>
        {shipment.events?.map(e => (
          <li key={e.occurredAt + e.stage}>
            {t(`detail.shipmentStatus.${e.stage.toLowerCase()}`)} ·{' '}
            {t('detail.manual')} ·{' '}
            <time dateTime={e.occurredAt}>
              {new Date(e.occurredAt).toLocaleString(locale)}
            </time>{' '}
            {!e.applied && t('detail.late')}
          </li>
        ))}
      </ol>
    </div>
  );
}
