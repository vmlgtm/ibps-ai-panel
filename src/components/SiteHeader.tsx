'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, X, ArrowRight, LogOut, User, CreditCard } from 'lucide-react';
import { SITE_CONFIG } from '@/lib/site-config';
import { AuthNavButton } from '@/components/AuthNavButton';
import { useAccount } from '@/components/AccountProvider';
import { authClient } from '@/lib/auth/client';

interface SiteHeaderProps {
  rightSlot?: React.ReactNode;
  showStartCta?: boolean;
  mobileMenuExtra?: (closeMenu: () => void) => React.ReactNode;
}

export function SiteHeader({
  rightSlot,
  showStartCta = true,
  mobileMenuExtra,
}: SiteHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const { account, hasPaidCredits } = useAccount();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const closeMenu = () => setMobileMenuOpen(false);

  const handleMobileSignOut = async () => {
    closeMenu();
    await authClient.signOut();
    router.refresh();
  };

  const fullMocks = account?.profile?.fullMockCredits ?? 0;
  const drills = account?.profile?.drillCredits ?? 0;
  const creditsLabel =
    drills > 0
      ? `${fullMocks} ${fullMocks === 1 ? 'Mock' : 'Mocks'} · ${drills} ${drills === 1 ? 'Drill' : 'Drills'}`
      : `${fullMocks} ${fullMocks === 1 ? 'Mock' : 'Mocks'}`;

  const navLinkClass = (href: string) => {
    const active = pathname === href;
    return `h-8 inline-flex items-center px-2.5 rounded-lg transition-colors ${
      active
        ? 'bg-[#F4F4F5] text-[#18181B] font-semibold'
        : 'text-[#52525B] hover:text-[#18181B] font-medium hover:bg-[#F4F4F5]'
    }`;
  };

  const mobileLinkClass = (href: string) => {
    const active = pathname === href;
    return `min-h-11 px-3 rounded-xl flex items-center justify-between text-sm transition-colors ${
      active
        ? 'bg-[#F4F4F5] text-[#18181B] font-semibold'
        : 'text-[#18181B] font-medium hover:bg-[#F4F4F5]'
    }`;
  };

  return (
    <header className="min-h-14 pt-safe border-b border-[#F4F4F5] bg-white/95 sm:bg-white/85 sm:backdrop-blur-md sticky top-0 z-40 print:hidden">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <Link href="/" onClick={closeMenu} className="flex items-center gap-2.5 group shrink-0">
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

        {/* Unified Desktop Navigation */}
        <nav aria-label="Primary" className="hidden sm:flex items-center gap-1.5 text-xs">
          {!showStartCta && (
            <Link href="/" className={navLinkClass('/')}>
              Practice
            </Link>
          )}

          {!hasPaidCredits && (
            <Link href="/pricing" className={navLinkClass('/pricing')}>
              Pricing
            </Link>
          )}

          {!rightSlot && (
            <Link href="/contact" className={navLinkClass('/contact')}>
              Contact
            </Link>
          )}

          {rightSlot && (
            <div className="flex items-center gap-1">{rightSlot}</div>
          )}

          {hasPaidCredits && (
            <Link
              href="/account"
              title="View your credits and receipts"
              className="h-8 inline-flex items-center gap-1.5 px-3 rounded-full bg-[#F0FDFA] hover:bg-[#CCFBF1]/70 border border-[#CCFBF1] text-[#0F766E] text-[11px] font-mono font-semibold transition-colors whitespace-nowrap ml-0.5"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488]" aria-hidden="true" />
              <span>{creditsLabel}</span>
            </Link>
          )}

          {showStartCta && (
            <Link
              href="/"
              className="ml-1 h-8 inline-flex items-center px-3.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold shadow-[0_2px_0_#000] active:translate-y-0.5 transition whitespace-nowrap"
            >
              Start Practice
            </Link>
          )}

          <div className="pl-1 flex items-center">
            <AuthNavButton />
          </div>
        </nav>

        {/* Mobile Compact Bar + Hamburger */}
        <div className="flex sm:hidden items-center gap-2 shrink-0">
          <AuthNavButton compact />
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle navigation menu"
            className="w-9 h-9 flex items-center justify-center rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-[#18181B] transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <Menu className="w-4 h-4" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Slide-Down Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="sm:hidden border-t border-[#F4F4F5] bg-white px-4 py-3 space-y-1.5 shadow-lg animate-fade-in"
        >
          {hasPaidCredits && (
            <Link
              href="/account"
              onClick={closeMenu}
              className="mb-1 px-3 py-2.5 rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] flex items-center justify-between text-xs font-mono font-semibold text-[#0F766E]"
            >
              <span className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#0D9488]" aria-hidden="true" />
                <span>{creditsLabel}</span>
              </span>
              <span className="font-sans text-[11px] font-medium">View Account →</span>
            </Link>
          )}

          <Link href="/" onClick={closeMenu} className={mobileLinkClass('/')}>
            <span>Practice Board</span>
          </Link>

          <Link href="/pricing" onClick={closeMenu} className={mobileLinkClass('/pricing')}>
            <span className="flex items-center gap-2">
              {hasPaidCredits && <CreditCard className="w-4 h-4 text-[#0D9488]" strokeWidth={1.75} />}
              <span>{hasPaidCredits ? 'Top up Credits' : 'Pricing & Packs'}</span>
            </span>
          </Link>

          <Link href="/contact" onClick={closeMenu} className={mobileLinkClass('/contact')}>
            <span>Contact &amp; Support</span>
          </Link>

          {mobileMenuExtra && (
            <div className="pt-1.5 border-t border-[#F4F4F5] space-y-1.5">
              {mobileMenuExtra(closeMenu)}
            </div>
          )}

          {session?.user && (
            <div className="pt-1.5 border-t border-[#F4F4F5] space-y-1.5">
              <Link
                href="/account"
                onClick={closeMenu}
                className={mobileLinkClass('/account')}
              >
                <span className="flex items-center gap-2">
                  <User className="w-4 h-4 text-[#4F46E5]" strokeWidth={1.75} />
                  <span>My Account &amp; DAF</span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => void handleMobileSignOut()}
                className="w-full min-h-11 px-3 rounded-xl flex items-center gap-2 text-sm font-medium text-[#E11D48] hover:bg-[#FFF1F2] transition-colors cursor-pointer text-left"
              >
                <LogOut className="w-4 h-4" strokeWidth={1.75} />
                <span>Sign out</span>
              </button>
            </div>
          )}

          {showStartCta && (
            <div className="pt-2">
              <Link
                href="/"
                onClick={closeMenu}
                className="w-full min-h-11 px-4 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-[0_2px_0_#000]"
              >
                <span>Start Practice</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2} />
              </Link>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}
