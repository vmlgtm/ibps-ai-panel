'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronDown,
  CreditCard,
  FileText,
  Loader2,
  LogOut,
  Sparkles,
  User,
} from 'lucide-react';
import { authClient } from '@/lib/auth/client';
import { useAccount } from '@/components/AccountProvider';
import { CandidateAvatar } from '@/components/CandidateAvatar';

export function AuthNavButton({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const { account, hasSavedDaf, hasPaidCredits } = useAccount();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  if (isPending) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex rounded-full bg-[#F4F4F5] animate-pulse ${
          compact ? 'h-9 w-9' : 'h-8 w-10'
        }`}
      />
    );
  }

  if (!session?.user) {
    return (
      <Link
        href="/auth/sign-in"
        className={`inline-flex items-center border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-[#18181B] text-xs font-semibold transition-colors whitespace-nowrap ${
          compact ? 'h-9 px-3 rounded-xl' : 'h-8 px-3 rounded-lg'
        }`}
      >
        Sign in
      </Link>
    );
  }

  const displayName =
    account?.profile?.fullName?.trim() ||
    session.user.name?.trim() ||
    session.user.email?.split('@')[0] ||
    'Candidate';

  const fullMocks = account?.profile?.fullMockCredits ?? 0;
  const drills = account?.profile?.drillCredits ?? 1;

  const handleSignOut = async () => {
    try {
      setSigningOut(true);
      setMenuOpen(false);
      await authClient.signOut();
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div ref={containerRef} className="relative flex items-center">
      <button
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        aria-label="Open account menu"
        title={displayName}
        className={`inline-flex items-center rounded-full transition-all cursor-pointer ${
          compact ? 'w-9 h-9 p-0 justify-center' : 'h-8 p-0 pr-1.5 gap-1'
        } ${
          menuOpen
            ? 'bg-[#EEF2FF]/70 ring-2 ring-[#4F46E5]/20'
            : 'hover:bg-[#F4F4F5]'
        }`}
      >
        <CandidateAvatar
          name={displayName}
          email={session.user.email}
          size="sm"
          incompleteDot={!hasSavedDaf}
          className={compact ? 'w-9 h-9 text-sm' : undefined}
        />
        {!compact && (
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#71717A] transition-transform ${
              menuOpen ? 'rotate-180 text-[#4F46E5]' : ''
            }`}
            strokeWidth={1.75}
          />
        )}
      </button>

      {menuOpen && (
        <div
          role="menu"
          aria-label="Account menu"
          className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-[#E4E4E7] bg-white shadow-[0_12px_36px_rgba(24,24,27,0.12)] py-2 z-50 animate-fade-in"
        >
          {/* Header block */}
          <div className="px-3.5 py-2.5 border-b border-[#F4F4F5] space-y-2">
            <div className="flex items-center gap-2.5">
              <CandidateAvatar
                name={displayName}
                email={session.user.email}
                size="md"
                incompleteDot={!hasSavedDaf}
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#18181B] truncate">
                  {displayName}
                </p>
                <p className="text-[11px] text-[#71717A] truncate">
                  {session.user.email}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F0FDFA] border border-[#CCFBF1] text-[10px] font-mono font-semibold text-[#0F766E]">
                {fullMocks} Full {fullMocks === 1 ? 'Mock' : 'Mocks'}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF2FF] border border-[#C7D2FE] text-[10px] font-mono font-semibold text-[#4F46E5]">
                {drills} {drills === 1 ? 'Drill' : 'Drills'}
              </span>
            </div>
          </div>

          <div className="py-1 px-1.5 space-y-0.5">
            {!hasSavedDaf && (
              <Link
                href="/account#daf-form"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#FEFCE8] hover:bg-[#FEF3C7] border border-[#FDE68A] text-xs font-semibold text-[#92400E] transition-colors mb-1"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[#D97706]" strokeWidth={1.75} />
                  <span>Complete your DAF (30s)</span>
                </span>
                <span className="text-[10px] font-mono text-[#B45309]">→</span>
              </Link>
            )}

            <Link
              href="/account"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-[#18181B] hover:bg-[#F4F4F5] transition-colors"
            >
              <User className="w-3.5 h-3.5 text-[#4F46E5]" strokeWidth={1.75} />
              <span>My Account &amp; DAF</span>
            </Link>

            <Link
              href="/pricing"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-[#18181B] hover:bg-[#F4F4F5] transition-colors"
            >
              {hasPaidCredits ? (
                <CreditCard className="w-3.5 h-3.5 text-[#0D9488]" strokeWidth={1.75} />
              ) : (
                <FileText className="w-3.5 h-3.5 text-[#52525B]" strokeWidth={1.75} />
              )}
              <span>{hasPaidCredits ? 'Top up Credits' : 'Pricing & Packs'}</span>
            </Link>
          </div>

          <div className="mt-1 pt-1 px-1.5 border-t border-[#F4F4F5]">
            <button
              type="button"
              role="menuitem"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-[#E11D48] hover:bg-[#FFF1F2] transition-colors cursor-pointer disabled:opacity-50 text-left"
            >
              {signingOut ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
              <span>Sign out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
