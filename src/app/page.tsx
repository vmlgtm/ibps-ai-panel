import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { HomeClient } from '@/components/HomeClient';
import { JsonLd } from '@/components/JsonLd';
import { DEFAULT_OG_IMAGE, DEFAULT_TWITTER_IMAGE, SITE_URL } from '@/lib/seo';
import { PRICING_PACKS, SITE_CONFIG } from '@/lib/site-config';

export const metadata: Metadata = {
  title: {
    absolute: 'Merit — AI Practice Interview Board for IBPS & SBI PO',
  },
  description:
    'Independent AI 4-member mock interview board for IBPS PO & SBI PO. Live voice viva with DAF drills, RBI policy questions, and 100-mark scorecards.',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'Merit — AI Practice Interview Board for IBPS & SBI PO',
    description: SITE_CONFIG.tagline,
    url: '/',
    siteName: SITE_CONFIG.brandName,
    locale: 'en_IN',
    type: 'website',
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Merit — AI Practice Interview Board for IBPS & SBI PO',
    description: SITE_CONFIG.tagline,
    images: [DEFAULT_TWITTER_IMAGE],
  },
};

const homeJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE_CONFIG.brandName,
      url: SITE_URL,
      logo: `${SITE_URL}/icons/icon-512.png`,
      email: SITE_CONFIG.supportEmail,
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: SITE_CONFIG.brandName,
      url: SITE_URL,
      inLanguage: 'en-IN',
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
    {
      '@type': 'WebApplication',
      '@id': `${SITE_URL}/#app`,
      name: SITE_CONFIG.brandName,
      url: SITE_URL,
      description: SITE_CONFIG.tagline,
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Web',
      inLanguage: ['en-IN', 'hi-IN'],
      provider: { '@id': `${SITE_URL}/#organization` },
      offers: PRICING_PACKS.map((pack) => ({
        '@type': 'Offer',
        name: pack.name,
        price: pack.priceInr,
        priceCurrency: 'INR',
        url: `${SITE_URL}${pack.ctaHref}`,
      })),
    },
  ],
};

function HomepagePricingSection() {
  return (
    <section
      aria-label="Practice packs and pricing"
      className="max-w-3xl mx-auto pt-4 space-y-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display font-bold text-base text-[#18181B]">
          One-Time Practice Packs
        </h2>
        <Link
          href="/pricing"
          className="text-xs font-semibold text-[#4F46E5] hover:underline inline-flex items-center gap-1"
        >
          <span>Compare plans &amp; pricing</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
        </Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display font-bold text-sm text-[#18181B]">
              Free mock interview with 1 panelist
            </h3>
            <span className="font-mono font-bold text-sm text-[#18181B] tabular-nums">₹0</span>
          </div>
          <p className="text-[#52525B] leading-relaxed">
            1 mock interview with the Chairman (Seat 1, 3–4 questions) with sample scorecard feedback.
          </p>
        </div>
        <Link
          href="/pricing"
          className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] hover:border-[#C7D2FE] hover:bg-white p-4 space-y-1 transition-colors block"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display font-bold text-sm text-[#18181B]">Starter</h3>
            <span className="font-mono font-bold text-sm text-[#18181B] tabular-nums">₹199</span>
          </div>
          <p className="text-[#52525B] leading-relaxed">
            3 full 4-member mock boards with pre-interview dossier and 100-mark scorecard.
          </p>
        </Link>
        <Link
          href="/pricing"
          className="rounded-xl border border-[#C7D2FE] bg-[#EEF2FF]/45 hover:bg-[#EEF2FF]/75 p-4 space-y-1 transition-colors block"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display font-bold text-sm text-[#18181B]">Complete Board Pass</h3>
            <span className="font-mono font-bold text-sm text-[#4F46E5] tabular-nums">₹499</span>
          </div>
          <p className="text-[#52525B] leading-relaxed">
            5 full 4-member mocks plus 5 single-seat drills, Standard &amp; Stress panels.
          </p>
        </Link>
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <>
      <JsonLd data={homeJsonLd} />
      <HomeClient pricingSection={<HomepagePricingSection />} />
    </>
  );
}
