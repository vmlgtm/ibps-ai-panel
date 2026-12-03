'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/auth/client';
import { LogOut, User, Loader2 } from 'lucide-react';

export function AuthNavButton({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [signingOut, setSigningOut] = useState(false);

  if (isPending) {
    return (
      <span
        aria-hidden="true"
        className="inline-flex h-8 w-16 rounded-lg bg-[#F4F4F5] animate-pulse"
      />
    );
  }

  if (!session?.user) {
    return (
      <Link
        href="/auth/sign-in"
        className="min-h-9 inline-flex items-center px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-[#18181B] text-xs font-semibold transition-colors whitespace-nowrap"
      >
        Sign in
      </Link>
    );
  }

  const displayName =
    session.user.name?.trim().split(/\s+/)[0] ||
    session.user.email?.split('@')[0] ||
    'Account';

  const handleSignOut = async () => {
    try {
      setSigningOut(true);
      await authClient.signOut();
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="flex items-center gap-1.5">
      <Link
        href="/account"
        className="min-h-9 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-[#18181B] text-xs font-medium transition-colors whitespace-nowrap"
        title={session.user.email || 'Account'}
      >
        <User className="w-3.5 h-3.5 text-[#4F46E5] shrink-0" strokeWidth={1.75} />
        <span className={compact ? 'max-w-[78px] truncate' : 'max-w-[96px] truncate'}>
          {displayName}
        </span>
      </Link>
      {!compact && (
        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          aria-label="Sign out"
          title="Sign out"
          className="p-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-[#52525B] hover:text-[#18181B] transition-colors cursor-pointer disabled:opacity-50"
        >
          {signingOut ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
          )}
        </button>
      )}
    </div>
  );
}
