import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { JsonLd } from '@/components/JsonLd';
import { MeritCalculator } from '@/components/MeritCalculator';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { createPageMetadata, SITE_URL } from '@/lib/seo';

export const metadata = createPageMetadata({
  title: 'IBPS PO 80:20 & SBI PO 75:25 Final Merit Calculator',
  description:
    'Project your IBPS PO final merit (Mains out of 225 at 80, interview out of 100 at 20) or SBI PO final merit (Mains out of 230 at 75, Phase III out of 50 at 25).',
  path: '/calculator',
  keywords: [
    'IBPS PO 80 20 calculator',
    'SBI PO final merit calculator',
    'IBPS PO interview marks weightage',
    'bank PO final score estimator',
  ],
});

const CALCULATOR_FAQS = [
  {
    q: 'How is the IBPS PO 80:20 final merit score calculated?',
    a: 'Your Mains score out of 225 is scaled to 80 marks, and your Interview score out of 100 is scaled to 20 marks. Both numbers are added to get your final merit score out of 100.',
  },
  {
    q: 'How does the SBI PO Phase-III weightage work?',
    a: 'Under SBI advertisement CRPD/PO/2026-27/09, Mains (objective 200 + descriptive 30 = 230) is normalised to 75. Phase III is Group Exercise 20 + Interview 30 = 50, normalised to 25. Preliminary marks are not added.',
  },
  {
    q: 'How many interview marks can change the final result?',
    a: 'For IBPS PO, every 5 marks in the 100-mark interview equals 1 mark on the final list. For SBI PO, every 2 marks in the 50-mark Phase III (Group Exercise + Interview) equals 1 final mark.',
  },
  {
    q: 'What is the minimum qualifying score in the IBPS PO interview?',
    a: 'Candidates must score at least 40% in the interview (35% for SC/ST/OBC/PwBD categories) to be considered for provisional allotment.',
  },
];

const calculatorJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      name: 'IBPS PO 80:20 & SBI PO 75:25 Final Merit Calculator',
      url: `${SITE_URL}/calculator`,
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Web',
      inLanguage: 'en-IN',
      isAccessibleForFree: true,
    },
    {
      '@type': 'FAQPage',
      mainEntity: CALCULATOR_FAQS.map((item) => ({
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

export default function CalculatorPage() {
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#18181B] flex flex-col">
      <JsonLd data={calculatorJsonLd} />
      <SiteHeader />

      <main id="main-content" className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-10">
        <section className="max-w-2xl space-y-2.5">
          <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-[#18181B]">
            IBPS PO &amp; SBI PO Final Merit Calculator
          </h1>
          <p className="text-sm text-[#52525B] leading-relaxed">
            IBPS PO scales Mains (out of 225) to 80 and the interview (out of 100) to 20. SBI PO,
            under advertisement CRPD/PO/2026-27/09, scales Mains (out of 230) to 75 and Phase III
            (Group Exercise 20 + Interview 30) to 25.
          </p>
        </section>

        <MeritCalculator />

        <section className="rounded-2xl border border-[#C7D2FE] bg-[#EEF2FF]/60 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display font-bold text-lg text-[#18181B]">
              Practice with the 4-Member Board
            </h2>
            <p className="text-xs text-[#52525B] leading-relaxed">
              Test your answers live against a Chairman, RBI Nominee, Economist, and CGM HR, then
              review your 100-mark scorecard.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/"
              className="px-4 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold flex items-center gap-1.5 shadow-[0_2px_0_#000] active:translate-y-0.5 transition"
            >
              <span>Start Free Drill</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
            </Link>
            <Link
              href="/pricing"
              className="px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-xs font-semibold text-[#18181B] transition-colors"
            >
              Pricing
            </Link>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="font-display font-bold text-2xl text-[#18181B]">
            Final Merit Questions
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {CALCULATOR_FAQS.map((item) => (
              <div
                key={item.q}
                className="rounded-xl border border-[#E4E4E7] bg-white p-4 space-y-1.5"
              >
                <h3 className="text-xs font-semibold text-[#18181B]">{item.q}</h3>
                <p className="text-xs text-[#52525B] leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
