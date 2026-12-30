export type ProgressEvent = {
  stage: 'IN_TRANSIT' | 'DELAYED' | 'DELIVERED';
  occurredAt: string;
  source: 'MANUAL';
  applied: boolean;
};
// Only pre-approved destinations. Never interpolate a carrier-supplied URL.
export function trackingLink(carrier?: string | null, number?: string | null) {
  if (!number || !/^[A-Za-z0-9-]{1,120}$/.test(number)) return null;
  switch (carrier?.toUpperCase()) {
    case 'UPS':
      return `https://www.ups.com/track?tracknum=${encodeURIComponent(number)}`;
    case 'USPS':
      return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(number)}`;
    default:
      return null;
  }
}
