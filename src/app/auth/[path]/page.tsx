'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { InAppBrowserBanner } from '@/components/InAppBrowserBanner';
import { markGoogleSignInAttempt } from '@/lib/analytics';
import { authClient } from '@/lib/auth/client';
import { AlertCircle, Loader2, ShieldCheck } from 'lucide-react';

function resolveSafeRedirect(raw: string | null): string {
  if (!raw) return '/account';
  if (!raw.startsWith('/') || raw.startsWith('//')) return '/account';
  return raw;
}

function AuthCardContent() {
  const searchParams = useSearchParams();
  const safeRedirect = useMemo(
    () => resolveSafeRedirect(searchParams.get('redirectTo') || searchParams.get('callbackUrl')),
    [searchParams]
  );

  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    try {
      setGoogleLoading(true);
      markGoogleSignInAttempt();
      const res = await authClient.signIn.social({
        provider: 'google',
        callbackURL: safeRedirect,
      });
      if (res?.error) {
        setError(res.error.message || 'Unable to start Google Sign-In.');
        setGoogleLoading(false);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to start Google Sign-In.');
      setGoogleLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen bg-white text-[#18181B] flex flex-col"
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 50% -15%, rgba(129, 140, 248, 0.14), rgba(251, 146, 60, 0.08) 42%, rgba(255,255,255,0) 70%)',
      }}
    >
      <SiteHeader showStartCta={false} />
      <InAppBrowserBanner context="auth" />

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-[#E4E4E7] bg-white p-6 sm:p-7 shadow-[0_8px_30px_rgba(24,24,27,0.06)] space-y-5">
          <div className="space-y-1.5 text-center">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B]">
              Sign in to Merit
            </h1>
            <p className="text-xs text-[#52525B] leading-relaxed">
              Access your IBPS &amp; SBI PO interview board, DAF profile, and saved scorecards.
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading}
            className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#FAFAFA] text-sm font-semibold text-[#18181B] shadow-[0_2px_0_#E4E4E7] active:translate-y-0.5 transition cursor-pointer disabled:opacity-60"
          >
            {googleLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
            )}
            <span>Continue with Google</span>
          </button>

          <div className="flex items-start gap-2 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-3.5 py-2.5 text-xs text-[#52525B] leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
            <span>
              Includes{' '}
              <strong className="text-[#18181B]">
                1 free mock interview with 1 panelist (the Chairman, Seat 1)
              </strong>
              . Sign in with Google to prevent duplicate trial accounts.
            </span>
          </div>

          <p className="pt-1 text-center text-[11px] text-[#71717A]">
            By continuing, you agree to our{' '}
            <Link href="/terms" className="underline hover:text-[#18181B]">
              Terms
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="underline hover:text-[#18181B]">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center text-xs text-[#71717A]">
          Loading sign-in...
        </div>
      }
    >
      <AuthCardContent />
    </Suspense>
  );
}
