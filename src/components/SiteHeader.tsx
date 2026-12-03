'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Menu, X, ArrowRight, LogOut, User } from 'lucide-react';
import { SITE_CONFIG } from '@/lib/site-config';
import { AuthNavButton } from '@/components/AuthNavButton';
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
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const closeMenu = () => setMobileMenuOpen(false);

  const handleMobileSignOut = async () => {
    closeMenu();
    await authClient.signOut();
    router.refresh();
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

        {/* Desktop Navigation */}
        {rightSlot ? (
          <div className="hidden sm:flex items-center gap-2">
            {rightSlot}
            <AuthNavButton />
          </div>
        ) : (
          <nav aria-label="Primary" className="hidden sm:flex items-center gap-2 sm:gap-3 text-xs">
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

        {/* Mobile Compact Bar + Hamburger */}
        <div className="flex sm:hidden items-center gap-2 shrink-0">
          <AuthNavButton compact />
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle navigation menu"
            className="min-w-10 min-h-10 flex items-center justify-center rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-[#18181B] transition-colors cursor-pointer"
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
          <Link
            href="/"
            onClick={closeMenu}
            className="min-h-11 px-3 rounded-xl flex items-center justify-between text-sm font-medium text-[#18181B] hover:bg-[#F4F4F5] transition-colors"
          >
            <span>Practice Board</span>
          </Link>
          <Link
            href="/pricing"
            onClick={closeMenu}
            className="min-h-11 px-3 rounded-xl flex items-center justify-between text-sm font-medium text-[#18181B] hover:bg-[#F4F4F5] transition-colors"
          >
            <span>Pricing &amp; Packs</span>
          </Link>
          <Link
            href="/contact"
            onClick={closeMenu}
            className="min-h-11 px-3 rounded-xl flex items-center justify-between text-sm font-medium text-[#18181B] hover:bg-[#F4F4F5] transition-colors"
          >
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
                className="min-h-11 px-3 rounded-xl flex items-center gap-2 text-sm font-medium text-[#18181B] hover:bg-[#F4F4F5] transition-colors"
              >
                <User className="w-4 h-4 text-[#4F46E5]" strokeWidth={1.75} />
                <span>My Account &amp; Credits</span>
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
