import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { createPageMetadata } from '@/lib/seo';
import { SITE_CONFIG } from '@/lib/site-config';

export const metadata = createPageMetadata({
  title: 'Cancellation & Refund Policy',
  description:
    'Clear cancellation, credit restoration, and refund policy for Merit one-time mock interview packs.',
  path: '/refunds',
  useDefaultSocialImages: true,
});

export default function RefundsPage() {
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#18181B] flex flex-col">
      <SiteHeader />

      <main id="main-content" className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-6">
        <div className="space-y-2 border-b border-[#E4E4E7] pb-6">
          <p className="text-xs font-mono font-semibold text-[#4F46E5] uppercase tracking-wider">Billing</p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-[#18181B]">
            Cancellation &amp; Refund Policy
          </h1>
          <p className="text-xs text-[#71717A] font-mono">
            Last updated: {SITE_CONFIG.lastUpdated} · {SITE_CONFIG.operatorName}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-6 sm:p-8 space-y-7 text-xs sm:text-sm text-[#3F3F46] leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#18181B]">
              1. One-Time Packs &amp; Cancellation
            </h2>
            <p>
              All interview packs on Merit are one-time purchases valid for 60 days. There are no
              recurring subscriptions or automatic renewals, so you never need to cancel a standing
              mandate. You may stop using the service at any time.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#18181B]">
              2. Eligible Full Refunds &amp; Credit Restorations
            </h2>
            <p>You are eligible for a 100% refund (or free credit restoration, if preferred) if:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#3F3F46]">
              <li>
                <strong className="text-[#18181B]">Duplicate Payment:</strong> You were accidentally charged more than once for
                the same pack order.
              </li>
              <li>
                <strong className="text-[#18181B]">Debited Without Credit Allocation:</strong> Money was debited from your
                bank/UPI/card account, but session credits were not added within 24 hours.
              </li>
              <li>
                <strong className="text-[#18181B]">Verified Technical Outage:</strong> A server-side or platform outage
                prevented you from starting a session and you have not consumed the purchased
                credits.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#18181B]">3. Non-Refundable Cases</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-[#3F3F46]">
              <li>
                Digital session credits that have already been consumed in started or completed
                mock interviews.
              </li>
              <li>
                Dissatisfaction with AI-assigned mock scores, critiques, or exam outcomes, or
                expired credits after the 60-day validity window.
              </li>
              <li>
                Issues caused strictly by unsupported browsers, blocked microphone permissions, or
                local internet disconnection on the user&apos;s device (if a session drops mid-way
                due to a verified platform error, contact support for a credit restoration).
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#18181B]">
              4. How to Request a Refund &amp; Processing Timeline
            </h2>
            <p>
              Email{' '}
              <a
                href={`mailto:${SITE_CONFIG.supportEmail}?subject=Refund%20Request`}
                className="text-[#4F46E5] hover:underline font-medium"
              >
                {SITE_CONFIG.supportEmail}
              </a>{' '}
              within <strong className="text-[#18181B]">7 days</strong> of the transaction with:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-[#3F3F46]">
              <li>Your registered email address</li>
              <li>Razorpay Payment ID / Order ID or UPI UTR reference number</li>
              <li>A brief description (or screenshot) of the issue</li>
            </ul>
            <p>
              We review refund requests within 2 business days. Once approved, refunds are initiated
              to your original payment method (UPI, card, or bank account) and typically settle
              within <strong className="text-[#18181B]">5–7 business days</strong> depending on your bank. Need help right now?
              Visit our{' '}
              <Link href="/contact" className="text-[#4F46E5] hover:underline font-medium">
                Contact page
              </Link>
              .
            </p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
