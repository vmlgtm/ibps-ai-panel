import Script from 'next/script';
import { readGaMeasurementId, readGoogleAdsId } from '@/lib/analytics';

export function GoogleTags() {
  const gaId = readGaMeasurementId();
  const adsId = readGoogleAdsId();
  const primaryId = gaId || adsId;
  if (!primaryId) return null;

  const ids = [gaId, adsId].filter((id): id is string => Boolean(id));
  const bootstrap = [
    'window.dataLayer = window.dataLayer || [];',
    'function gtag(){dataLayer.push(arguments);}',
    "gtag('js', new Date());",
    ...ids.map((id) => `gtag('config', '${id}');`),
  ].join('\n');

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(primaryId)}`}
        strategy="afterInteractive"
      />
      <Script id="merit-gtag" strategy="afterInteractive">
        {bootstrap}
      </Script>
    </>
  );
}
