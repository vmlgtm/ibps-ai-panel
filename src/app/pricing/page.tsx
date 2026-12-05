import Link from 'next/link';
import { Suspense } from 'react';
import { Check, ShieldAlert, ArrowRight } from 'lucide-react';
import { JsonLd } from '@/components/JsonLd';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import {
  PricingCheckoutNotice,
  RazorpayCheckoutButton,
} from '@/components/RazorpayCheckoutButton';
import { createPageMetadata, SITE_URL } from '@/lib/seo';
import { PRICING_PACKS, SITE_CONFIG } from '@/lib/site-config';

export const metadata = createPageMetadata({
  title: 'Merit Pricing: Free IBPS/SBI PO Mock, ₹199 Starter, ₹499',
  absoluteTitle: true,
  description:
    'Start with a free mock interview with 1 panelist, or pick Starter ₹199 (3 mocks) and Complete Board Pass ₹499 (10 sessions) for IBPS & SBI PO.',
  path: '/pricing',
});

const INCLUDED_FEATURES = [
  {
    title: '4 Distinct AI Panelists',
    detail: 'Chairman (Personal/DAF), RBI Nominee, Economist, and CGM HR & Rural Banking.',
  },
  {
    title: 'Indian English, Hinglish & Hindi',
    detail: 'Voice conversation with grassroots Hindi branch scenario practice on Seat 4.',
  },
  {
    title: 'Pre-Interview Dossier',
    detail: 'Tailored hometown, degree cross-questioning, RBI policy rates & current affairs brief.',
  },
  {
    title: '100-Mark Scorecard & Anti-Bluff',
    detail: 'Question-by-question critique, ideal model answers, and Mains 80:20 weightage estimate.',
  },
];

const FAQS = [
  {
    q: 'Are these recurring subscriptions?',
    a: 'No. Every pack is a one-time payment with zero auto-renewal. Credits stay valid for 60 days from purchase.',
  },
  {
    q: 'What is the difference between a Full Mock and a Single-Seat Drill?',
    a: 'A Full Mock puts you in front of all 4 panel seats sequentially (10–15 minutes). A Single-Seat Drill is a focused 1-on-1 practice round with one panelist (for example, Chairman DAF screening or RBI technical drilling).',
  },
  {
    q: 'Can I share one pack with friends?',
    a: 'No. Paid packs are meant for a single candidate profile (name and degree) so your adaptive weakness focus and question history remain accurate.',
  },
  {
    q: 'What is your refund policy?',
    a: 'Duplicate charges, failed credit allocations, or verified platform outages are 100% refundable within 5–7 business days. See our Refund Policy for full details.',
  },
  {
    q: 'Are RBI rates and scores guaranteed to be 100% accurate?',
    a: 'No. Merit is an AI-powered practice simulation. Panelist dialogue, policy rates, and scores can occasionally contain errors—always cross-check factual figures with official RBI, IBPS, and SBI circulars.',
  },
];

const pricingJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'ItemList',
      name: 'Merit Mock Interview Practice Packs',
      itemListElement: PRICING_PACKS.map((pack, index) => ({
        '@type': 'Offer',
        position: index + 1,
        name: pack.name,
        description: `${pack.sessionSummary}. ${pack.perSessionNote}.`,
        price: pack.priceInr,
        priceCurrency: 'INR',
        availability: 'https://schema.org/InStock',
        url: `${SITE_URL}/pricing`,
      })),
    },
    {
      '@type': 'FAQPage',
      mainEntity: FAQS.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.a,
        },
      })),
    },
  ],
};

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#18181B] flex flex-col">
      <JsonLd data={pricingJsonLd} />
      <SiteHeader />

      <main id="main-content" className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-10">
        {/* Hero */}
        <section className="text-center max-w-2xl mx-auto space-y-3">
          <div className="inline-flex items-center px-3 py-1 rounded-full bg-[#EEF2FF] border border-[#C7D2FE] text-[11px] font-mono font-semibold text-[#4F46E5]">
            <span>One-Time Exam Season Packs · No Auto-Renewal</span>
          </div>
          <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-[#18181B]">
            Practice Packs Built for Interview Season
          </h1>
          <p className="text-sm text-[#52525B] leading-relaxed">
            Start with a free mock interview with 1 panelist (the Chairman), then unlock full
            4-member mock boards with one-time UPI or card packs valid for 60 days.
          </p>
        </section>

        {/* Post-sign-in checkout reminder */}
        <Suspense fallback={null}>
          <PricingCheckoutNotice />
        </Suspense>

        {/* Pricing Grid */}
        <section aria-label="Pricing packs" className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {PRICING_PACKS.map((pack) => (
            <div
              key={pack.id}
              className={`rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-6 border bg-white ${
                pack.popular
                  ? 'border-[#4F46E5] ring-2 ring-[#4F46E5]/15 shadow-[0_10px_35px_rgba(79,70,229,0.08)]'
                  : 'border-[#E4E4E7] shadow-2xs'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display font-bold text-xl text-[#18181B]">{pack.name}</h2>
                    <p className="text-xs text-[#52525B] mt-0.5">{pack.sessionSummary}</p>
                  </div>
                  {pack.popular && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#EEF2FF] border border-[#C7D2FE] text-[10px] font-mono font-semibold text-[#4F46E5] shrink-0">
                      Most Popular
                    </span>
                  )}
                </div>

                <div className="space-y-1 pb-4 border-b border-[#F4F4F5]">
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-mono font-bold text-[#18181B] tabular-nums">
                      {pack.priceLabel}
                    </span>
                    {pack.priceInr > 0 && (
                      <span className="text-xs text-[#71717A] font-mono">one-time</span>
                    )}
                  </div>
                  <p className="text-xs text-[#4F46E5] font-semibold">{pack.perSessionNote}</p>
                  <p className="text-[11px] text-[#71717A]">{pack.validityLabel}</p>
                </div>

                <ul className="space-y-2.5 text-xs text-[#3F3F46]">
                  {pack.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check
                        className="w-3.5 h-3.5 text-[#0D9488] shrink-0 mt-0.5"
                        strokeWidth={2.25}
                      />
                      <span className="leading-relaxed">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2 pt-2">
                {pack.id === 'starter' || pack.id === 'board-pass' ? (
                  <RazorpayCheckoutButton
                    packId={pack.id}
                    label={pack.ctaLabel}
                    popular={pack.popular}
                  />
                ) : (
                  <Link
                    href={pack.ctaHref}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 bg-[#18181B] hover:bg-[#27272A] text-white shadow-[0_2px_0_#000] active:translate-y-0.5"
                  >
                    <span>{pack.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </Link>
                )}
                {pack.priceInr > 0 && (
                  <p className="text-[11px] text-center text-[#71717A]">
                    Instant UPI / Card activation via Razorpay · 60-day validity
                  </p>
                )}
              </div>
            </div>
          ))}
        </section>

        {/* Included strip */}
        <section className="rounded-2xl border border-[#E4E4E7] bg-white p-5 sm:p-6 space-y-4">
          <h2 className="font-display font-bold text-lg text-[#18181B]">What Every Practice Session Includes</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {INCLUDED_FEATURES.map((item) => (
              <div
                key={item.title}
                className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-1"
              >
                <h3 className="text-xs font-semibold text-[#18181B]">{item.title}</h3>
                <p className="text-xs text-[#52525B] leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </section>

        {/* AI Accuracy Notice */}
        <section className="rounded-2xl border border-[#FDE68A] bg-[#FEFCE8] p-4 sm:p-5 flex items-start gap-3 text-xs text-[#92400E] leading-relaxed">
          <ShieldAlert className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" strokeWidth={1.75} />
          <div className="space-y-1">
            <p className="font-semibold text-[#78350F]">Practice &amp; AI Accuracy Notice</p>
            <p className="text-[#92400E]">
              {SITE_CONFIG.nonAffiliationNotice} {SITE_CONFIG.aiAccuracyNotice}
            </p>
          </div>
        </section>

        {/* FAQ */}
        <section className="space-y-4">
          <h2 className="font-display font-bold text-2xl text-[#18181B]">Frequently Asked Questions</h2>
          <div className="space-y-2.5">
            {FAQS.map((item) => (
              <div
                key={item.q}
                className="rounded-xl border border-[#E4E4E7] bg-white p-4 space-y-1.5"
              >
                <h3 className="text-xs font-semibold text-[#18181B]">{item.q}</h3>
                <p className="text-xs text-[#52525B] leading-relaxed">
                  {item.a}{' '}
                  {item.q.includes('refund') && (
                    <Link href="/refunds" className="text-[#4F46E5] hover:underline font-medium">
                      Read Refund Policy →
                    </Link>
                  )}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
