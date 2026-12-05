'use client';

import Link from 'next/link';
import { useEffect } from 'react';

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error('Global error:', error);
  }, [error]);

  return (
    <html lang="en-IN">
      <head>
        <title>Something went wrong — Merit</title>
      </head>
      <body className="min-h-screen bg-[#FFFFFF] text-[#18181B] font-sans flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-[#E4E4E7] bg-white p-7 text-center space-y-5 shadow-xs">
          <div className="inline-flex items-center gap-2.5">
            <span className="grid grid-cols-2 gap-0.5" aria-hidden="true">
              <span className="w-2 h-2 rounded-full bg-[#4F46E5]" />
              <span className="w-2 h-2 rounded-full bg-[#0D9488]" />
              <span className="w-2 h-2 rounded-full bg-[#E11D48]" />
              <span className="w-2 h-2 rounded-full bg-[#D97706]" />
            </span>
            <span className="font-bold text-lg tracking-tight">Merit</span>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-xl font-bold tracking-tight">Something went wrong</h1>
            <p className="text-sm text-[#52525B] leading-relaxed">
              An unexpected application error occurred. Please try again.
            </p>
          </div>

          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => retry()}
              className="px-4 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold cursor-pointer"
            >
              Try again
            </button>
            <Link
              href="/"
              className="px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-xs font-semibold text-[#18181B]"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
