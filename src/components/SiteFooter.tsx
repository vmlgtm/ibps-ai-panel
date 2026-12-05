import React from 'react';
import Link from 'next/link';
import { SITE_CONFIG } from '@/lib/site-config';

export function SiteFooter() {
  return (
    <footer className="border-t border-[#E4E4E7] bg-[#FAFAFA] text-[#52525B] print:hidden">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="grid grid-cols-2 gap-0.5 shrink-0" aria-hidden="true">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#E11D48]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
            </span>
            <span className="text-base font-display font-bold text-[#18181B]">{SITE_CONFIG.brandName}</span>
            <span className="text-xs text-[#71717A]">· Interview Practice Board</span>
          </div>

          <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <Link href="/calculator" className="text-[#52525B] hover:text-[#18181B] font-medium transition-colors">
              Merit Calculator
            </Link>
            <Link
              href="/guides/ibps-sbi-po-interview-questions-answers"
              className="text-[#52525B] hover:text-[#18181B] font-medium transition-colors"
            >
              Guides
            </Link>
            <Link href="/pricing" className="text-[#52525B] hover:text-[#18181B] font-medium transition-colors">
              Pricing
            </Link>
            <Link href="/terms" className="text-[#52525B] hover:text-[#18181B] font-medium transition-colors">
              Terms
            </Link>
            <Link href="/privacy" className="text-[#52525B] hover:text-[#18181B] font-medium transition-colors">
              Privacy
            </Link>
            <Link href="/refunds" className="text-[#52525B] hover:text-[#18181B] font-medium transition-colors">
              Refunds
            </Link>
            <Link href="/contact" className="text-[#52525B] hover:text-[#18181B] font-medium transition-colors">
              Contact
            </Link>
          </nav>
        </div>

        <div className="rounded-xl border border-[#E4E4E7] bg-white p-3.5 text-xs text-[#52525B] leading-relaxed">
          <p>
            {SITE_CONFIG.nonAffiliationNotice} {SITE_CONFIG.aiAccuracyNotice}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#71717A]">
          <span>
            Support:{' '}
            <a
              href={`mailto:${SITE_CONFIG.supportEmail}`}
              className="text-[#18181B] hover:text-[#4F46E5] font-medium transition-colors"
            >
              {SITE_CONFIG.supportEmail}
            </a>
          </span>
          <span>© 2026 {SITE_CONFIG.brandName}. For educational practice only.</span>
        </div>
      </div>
    </footer>
  );
}
