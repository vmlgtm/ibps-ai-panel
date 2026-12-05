import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { createPageMetadata } from '@/lib/seo';
import { SITE_CONFIG } from '@/lib/site-config';

export const metadata = createPageMetadata({
  title: 'Terms & Conditions',
  description:
    'Terms of service, AI accuracy disclaimers, digital pack validity, and fair-use rules for Merit.',
  path: '/terms',
  useDefaultSocialImages: true,
});

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#18181B] flex flex-col">
      <SiteHeader />

      <main id="main-content" className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-6">
        <div className="space-y-2 border-b border-[#E4E4E7] pb-6">
          <p className="text-xs font-mono font-semibold text-[#4F46E5] uppercase tracking-wider">Legal</p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-[#18181B]">
            Terms &amp; Conditions
          </h1>
          <p className="text-xs text-[#71717A] font-mono">
            Last updated: {SITE_CONFIG.lastUpdated} · Operated by {SITE_CONFIG.operatorName}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-6 sm:p-8 space-y-7 text-xs sm:text-sm text-[#3F3F46] leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#18181B]">
              1. Independent Practice Platform &amp; Non-Affiliation
            </h2>
            <p>{SITE_CONFIG.nonAffiliationNotice}</p>
            <p>
              Merit provides simulated mock interviews for educational and self-preparation purposes
              only. Participating in mock sessions or receiving high practice scores does not
              guarantee selection, interview marks, or employment with any public or private sector
              bank.
            </p>
          </section>

          <section className="space-y-2 rounded-xl border border-[#FDE68A] bg-[#FEFCE8] p-4">
            <h2 className="font-display font-bold text-lg text-[#78350F]">
              2. AI-Generated Content &amp; Accuracy Disclaimer
            </h2>
            <p className="text-[#92400E]">{SITE_CONFIG.aiAccuracyNotice}</p>
            <p className="text-[#92400E]">
              By clicking &ldquo;I agree&rdquo; and starting any mock session, you acknowledge that
              automated voice panelists, pre-interview dossiers, RBI policy figures, current affairs
              summaries, critiques, and model answers are probabilistic AI outputs and may contain
              factual errors, hallucinations, or outdated regulatory numbers. You agree to
              independently verify all banking norms and policy rates against official RBI, IBPS,
              and bank circulars before relying on them in an actual interview or exam.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#18181B]">
              3. Digital Credit Packs, Validity &amp; Fair Use
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-[#3F3F46]">
              <li>
                Paid interview packs (such as the Starter Pack and Complete Board Pass) are sold as
                one-time digital session credits in Indian Rupees (INR) with no automatic recurring
                billing.
              </li>
              <li>
                Unless explicitly stated otherwise at checkout, purchased session credits remain valid
                for <strong className="text-[#18181B]">60 calendar days</strong> from the date of purchase, after which unused
                credits expire.
              </li>
              <li>
                Each pack is licensed for use by a <strong className="text-[#18181B]">single candidate profile</strong> (locked
                to one candidate identity). Sharing accounts, reselling sessions, or running group
                access on a single pack is prohibited and may result in suspension without refund.
              </li>
              <li>
                To prevent abuse of real-time voice infrastructure, individual sessions are subject
                to reasonable duration caps (typically up to 18 minutes for full 4-member boards and
                up to 6 minutes for single-seat drills).
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#18181B]">
              4. Acceptable Use &amp; Prohibited Conduct
            </h2>
            <p>You agree not to:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#3F3F46]">
              <li>
                Attempt to extract, reverse-engineer, or abuse underlying API keys, session tokens,
                system prompts, or rate limits.
              </li>
              <li>
                Use automated scripts, bots, or scrapers to initiate interviews or harvest content
                from the platform.
              </li>
              <li>
                Submit unlawful, abusive, defamatory, or infringing text or audio during practice
                sessions.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#18181B]">5. Payments &amp; Refunds</h2>
            <p>
              All payments are processed securely through authorized payment aggregators (such as
              Razorpay) via UPI, cards, or netbanking. Refunds and cancellations are governed by our{' '}
              <Link href="/refunds" className="text-[#4F46E5] hover:underline font-medium">
                Cancellation &amp; Refund Policy
              </Link>
              .
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#18181B]">
              6. Limitation of Liability &amp; Governing Law
            </h2>
            <p>
              To the maximum extent permitted by applicable law, Merit and its operator shall not be
              liable for any indirect, incidental, or consequential damages arising from your use of
              the platform, exam outcomes, or reliance on AI-generated information. Merit&apos;s
              aggregate liability for any paid order shall not exceed the amount paid by you for that
              specific pack. These terms are governed by the laws of India.
            </p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
