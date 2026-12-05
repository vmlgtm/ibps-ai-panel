import Link from 'next/link';
import { Suspense } from 'react';
import { Mail, Phone, Clock, MapPin, CreditCard } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { createPageMetadata } from '@/lib/seo';
import { PRICING_PACKS, SITE_CONFIG } from '@/lib/site-config';

export const metadata = createPageMetadata({
  title: 'Contact Us',
  description:
    'Contact Merit support for billing, UPI payment queries, refund requests, or technical help.',
  path: '/contact',
  useDefaultSocialImages: true,
});

async function SelectedPackBanner({
  searchParams,
}: {
  searchParams: Promise<{ pack?: string }>;
}) {
  const { pack } = await searchParams;
  const selectedPack = PRICING_PACKS.find((p) => p.id === pack && p.priceInr > 0);
  if (!selectedPack) return null;

  return (
    <div className="rounded-2xl border border-[#FDE68A] bg-[#FEFCE8] p-5 space-y-2">
      <div className="flex items-center gap-2 text-xs font-semibold text-[#92400E]">
        <CreditCard className="w-4 h-4 text-[#D97706]" strokeWidth={1.75} />
        <span>
          Selected Pack: {selectedPack.name} ({selectedPack.priceLabel} ·{' '}
          {selectedPack.sessionSummary})
        </span>
      </div>
      <p className="text-xs text-[#52525B] leading-relaxed">
        You can purchase {selectedPack.name} directly with instant UPI &amp; card activation on our{' '}
        <Link
          href={`/pricing?checkout=${selectedPack.id}`}
          className="text-[#18181B] font-semibold hover:text-[#4F46E5] underline underline-offset-2"
        >
          Pricing page
        </Link>
        , email{' '}
        <a
          href={`mailto:${SITE_CONFIG.supportEmail}?subject=${encodeURIComponent(
            `Pack Support: ${selectedPack.name} (${selectedPack.priceLabel})`
          )}`}
          className="text-[#18181B] font-semibold hover:text-[#4F46E5] underline underline-offset-2"
        >
          {SITE_CONFIG.supportEmail}
        </a>{' '}
        for billing help, or start right away with the{' '}
        <Link href="/" className="text-[#18181B] font-semibold hover:text-[#4F46E5] underline underline-offset-2">
          Free mock interview with 1 panelist
        </Link>
        .
      </p>
    </div>
  );
}

export default function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ pack?: string }>;
}) {
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#18181B] flex flex-col">
      <SiteHeader />

      <main id="main-content" className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8">
        <div className="space-y-2 border-b border-[#E4E4E7] pb-6">
          <p className="text-xs font-mono font-semibold text-[#4F46E5] uppercase tracking-wider">Support</p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-[#18181B]">
            Contact Us
          </h1>
          <p className="text-sm text-[#52525B]">
            Reach out for pack access, UPI billing support, refund requests, or technical feedback.
          </p>
        </div>

        <Suspense fallback={null}>
          <SelectedPackBanner searchParams={searchParams} />
        </Suspense>

        {/* Contact Detail Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[#52525B]">
              <Mail className="w-4 h-4 text-[#4F46E5]" strokeWidth={1.75} />
              <span>Support Email</span>
            </div>
            <a
              href={`mailto:${SITE_CONFIG.supportEmail}`}
              className="text-sm font-semibold text-[#18181B] hover:text-[#4F46E5] transition-colors block break-all"
            >
              {SITE_CONFIG.supportEmail}
            </a>
            <p className="text-xs text-[#71717A]">Typical response within 24 business hours.</p>
          </div>

          {SITE_CONFIG.supportPhone && (
            <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium text-[#52525B]">
                <Phone className="w-4 h-4 text-[#0D9488]" strokeWidth={1.75} />
                <span>Phone / Support Desk</span>
              </div>
              <p className="text-sm font-mono font-semibold text-[#18181B]">{SITE_CONFIG.supportPhone}</p>
              <p className="text-xs text-[#71717A]">For urgent payment or access issues.</p>
            </div>
          )}

          <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[#52525B]">
              <Clock className="w-4 h-4 text-[#E11D48]" strokeWidth={1.75} />
              <span>Support Hours</span>
            </div>
            <p className="text-sm font-semibold text-[#18181B]">{SITE_CONFIG.supportHours}</p>
            <p className="text-xs text-[#71717A]">Closed on national &amp; bank holidays.</p>
          </div>

          <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[#52525B]">
              <MapPin className="w-4 h-4 text-[#D97706]" strokeWidth={1.75} />
              <span>Operator &amp; Location</span>
            </div>
            <p className="text-sm font-semibold text-[#18181B]">{SITE_CONFIG.operatorName}</p>
            <p className="text-xs text-[#71717A]">{SITE_CONFIG.businessLocation}</p>
          </div>
        </div>

        {/* Billing Help Box */}
        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5 sm:p-6 space-y-3 text-xs text-[#52525B] leading-relaxed">
          <h2 className="font-display font-bold text-lg text-[#18181B]">Billing &amp; Refund Queries</h2>
          <p className="text-[#52525B]">
            To help us resolve payment or credit questions quickly, please include your{' '}
            <strong className="text-[#18181B]">registered email address</strong> and your{' '}
            <strong className="text-[#18181B]">Razorpay Payment ID or UPI UTR reference</strong>.
          </p>
          <div className="flex flex-wrap gap-4 pt-1">
            <Link href="/pricing" className="text-[#4F46E5] hover:underline font-medium">
              View Pricing Packs →
            </Link>
            <Link href="/refunds" className="text-[#4F46E5] hover:underline font-medium">
              Read Refund Policy →
            </Link>
            <Link href="/terms" className="text-[#4F46E5] hover:underline font-medium">
              Terms &amp; Conditions →
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
