export function destinationLabel(
  countryCode: string,
  fallback: string,
  locale: string,
) {
  try {
    return (
      new Intl.DisplayNames([locale], { type: 'region' }).of(countryCode) ||
      fallback
    );
  } catch {
    return fallback;
  }
}
