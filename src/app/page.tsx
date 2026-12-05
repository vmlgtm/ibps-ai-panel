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

import {
  PanelAudioSampleSection,
  SampleScorecardSection,
  TesterQuotesPlaceholderSection,
} from '@/components/LandingProofSections';

function HomepagePricingSection() {
  return (
    <section
      aria-label="Practice packs and pricing teaser"
      className="max-w-3xl mx-auto pt-4 space-y-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="font-display font-bold text-base sm:text-lg text-[#18181B]">
            Pricing Teaser · One-Time Exam Season Packs
          </h2>
          <p className="text-xs text-[#52525B]">
            Start free with 1 panelist, or unlock all 4 panelists with the ₹199 Starter Pack.
          </p>
        </div>
        <Link
          href="/pricing"
          className="text-xs font-semibold text-[#4F46E5] hover:underline inline-flex items-center gap-1"
        >
          <span>See full pricing &amp; FAQ</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
        </Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <Link
          href="/room?seat=1"
          className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] hover:border-[#C7D2FE] hover:bg-white p-4 space-y-1.5 transition-colors flex flex-col justify-between"
        >
          <div className="space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-display font-bold text-sm text-[#18181B]">
                Free 1-Panelist Mock
              </h3>
              <span className="font-mono font-bold text-sm text-[#18181B] tabular-nums">₹0</span>
            </div>
            <p className="text-[#52525B] leading-relaxed">
              1 mock interview with the Chairman (Seat 1, up to 2 questions). No sign-in to start.
            </p>
          </div>
          <span className="text-[11px] font-semibold text-[#4F46E5] inline-flex items-center gap-1 pt-1">
            <span>Start free mock</span>
            <ArrowRight className="w-3 h-3" strokeWidth={2} />
          </span>
        </Link>
        <Link
          href="/pricing"
          className="rounded-xl border-2 border-[#4F46E5] bg-[#EEF2FF]/45 hover:bg-[#EEF2FF]/75 p-4 space-y-1.5 transition-colors flex flex-col justify-between shadow-2xs"
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2 py-0.5 rounded-full bg-white border border-[#C7D2FE] text-[10px] font-mono font-semibold text-[#4F46E5]">
                Starter Pack
              </span>
              <span className="font-mono font-bold text-base text-[#4F46E5] tabular-nums">₹199</span>
            </div>
            <h3 className="font-display font-bold text-sm text-[#18181B]">
              Unlock All 4 Panelists (3 Mocks)
            </h3>
            <p className="text-[#52525B] leading-relaxed">
              ₹66 per full 4-member board with pre-interview dossier &amp; 100-mark scorecard. Valid 60 days.
            </p>
          </div>
          <span className="text-[11px] font-semibold text-[#4F46E5] inline-flex items-center gap-1 pt-1">
            <span>View ₹199 Starter on Pricing</span>
            <ArrowRight className="w-3 h-3" strokeWidth={2} />
          </span>
        </Link>
        <Link
          href="/pricing"
          className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] hover:border-[#C7D2FE] hover:bg-white p-4 space-y-1.5 transition-colors flex flex-col justify-between"
        >
          <div className="space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-display font-bold text-sm text-[#18181B]">Complete Board Pass</h3>
              <span className="font-mono font-bold text-sm text-[#18181B] tabular-nums">₹499</span>
            </div>
            <p className="text-[#52525B] leading-relaxed">
              5 full 4-member mocks plus 5 single-seat drills, Standard &amp; Stress panels.
            </p>
          </div>
          <span className="text-[11px] font-semibold text-[#18181B] inline-flex items-center gap-1 pt-1">
            <span>Compare packs</span>
            <ArrowRight className="w-3 h-3" strokeWidth={2} />
          </span>
        </Link>
      </div>
    </section>
  );
}

function LandingProofBundle() {
  return (
    <div className="space-y-8 pt-2">
      <PanelAudioSampleSection />
      <SampleScorecardSection />
      <HomepagePricingSection />
      <TesterQuotesPlaceholderSection />
    </div>
  );
}

export default function HomePage() {
  return (
    <>
      <JsonLd data={homeJsonLd} />
      <HomeClient pricingSection={<LandingProofBundle />} />
    </>
  );
}
