import React from 'react';
import Link from 'next/link';
import { SITE_CONFIG } from '@/lib/site-config';
import { AuthNavButton } from '@/components/AuthNavButton';

interface SiteHeaderProps {
  rightSlot?: React.ReactNode;
  showStartCta?: boolean;
}

export function SiteHeader({ rightSlot, showStartCta = true }: SiteHeaderProps) {
  return (
    <header className="h-14 border-b border-[#F4F4F5] bg-white/85 backdrop-blur-md sticky top-0 z-40 print:hidden">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 group">
          <span className="grid grid-cols-2 gap-0.5 shrink-0" aria-hidden="true">
            <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5]" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488]" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#E11D48]" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
          </span>
          <span className="text-lg font-display font-bold tracking-tight text-[#18181B] group-hover:text-[#4F46E5] transition-colors">
            {SITE_CONFIG.brandName}
          </span>
          <span className="hidden sm:inline text-xs text-[#71717A] font-medium">
            IBPS &amp; SBI PO
          </span>
        </Link>

        {rightSlot ? (
          <div className="flex items-center gap-2">
            {rightSlot}
            <AuthNavButton />
          </div>
        ) : (
          <nav aria-label="Primary" className="flex items-center gap-2 sm:gap-3 text-xs">
            <Link
              href="/"
              className="text-[#52525B] hover:text-[#18181B] font-medium transition-colors px-2.5 py-1.5 rounded-lg hover:bg-[#F4F4F5]"
            >
              Practice
            </Link>
            <Link
              href="/pricing"
              className="text-[#52525B] hover:text-[#18181B] font-medium transition-colors px-2.5 py-1.5 rounded-lg hover:bg-[#F4F4F5]"
            >
              Pricing
            </Link>
            <Link
              href="/contact"
              className="text-[#52525B] hover:text-[#18181B] font-medium transition-colors px-2.5 py-1.5 rounded-lg hover:bg-[#F4F4F5]"
            >
              Contact
            </Link>
            <AuthNavButton />
            {showStartCta && (
              <Link
                href="/"
                className="px-3.5 py-1.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold shadow-[0_2px_0_#000] active:translate-y-0.5 transition"
              >
                Start Practice
              </Link>
            )}
          </nav>
        )}
      </div>
    </header>
  );
}
