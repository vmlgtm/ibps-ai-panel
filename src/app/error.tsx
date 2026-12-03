'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';

export default function AppError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error('Route error:', error);
  }, [error]);

  const digest =
    error instanceof Error && 'digest' in error && typeof error.digest === 'string'
      ? error.digest
      : null;

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#18181B] flex flex-col">
      <SiteHeader />

      <main
        id="main-content"
        className="flex-1 max-w-xl w-full mx-auto px-4 sm:px-6 py-16 flex flex-col items-center justify-center text-center"
      >
        <div className="w-full rounded-2xl border border-[#E4E4E7] bg-white p-6 sm:p-8 shadow-2xs space-y-5">
          <div className="mx-auto w-10 h-10 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] flex items-center justify-center">
            <AlertCircle className="w-5 h-5 text-[#E11D48]" strokeWidth={1.75} />
          </div>

          <div className="space-y-1.5">
            <h1 className="font-display font-bold text-2xl tracking-tight text-[#18181B]">
              Something went wrong
            </h1>
            <p className="text-sm text-[#52525B] leading-relaxed">
              This page ran into an unexpected error. Try reloading it or head back to the practice
              board.
            </p>
            {digest && (
              <p className="text-[11px] font-mono text-[#71717A] pt-1">Ref: {digest}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => retry()}
              className="px-4 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-[0_2px_0_#000] active:translate-y-0.5 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={2} />
              <span>Try again</span>
            </button>
            <Link
              href="/"
              className="px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-xs font-semibold text-[#18181B] transition-colors"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
