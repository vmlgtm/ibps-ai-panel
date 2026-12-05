import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';

export const metadata: Metadata = {
  title: 'Page not found',
  description: 'The page you requested does not exist or has moved.',
  alternates: null,
  openGraph: null,
  twitter: null,
};

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#18181B] flex flex-col">
      <SiteHeader />

      <main
        id="main-content"
        className="flex-1 max-w-xl w-full mx-auto px-4 sm:px-6 py-16 flex flex-col items-center justify-center text-center"
      >
        <div className="w-full rounded-2xl border border-[#E4E4E7] bg-white p-6 sm:p-8 shadow-2xs space-y-5">
          <div className="space-y-2">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-mono font-semibold text-[#52525B]">
              404
            </span>
            <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#18181B]">
              Page not found
            </h1>
            <p className="text-sm text-[#52525B] leading-relaxed">
              The page you requested does not exist or has moved.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <Link
              href="/"
              className="px-4 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-[0_2px_0_#000] active:translate-y-0.5 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2} />
              <span>Start free drill</span>
            </Link>
            <Link
              href="/calculator"
              className="px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-xs font-semibold text-[#18181B] transition-colors"
            >
              Merit Calculator
            </Link>
            <Link
              href="/pricing"
              className="px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-xs font-semibold text-[#18181B] transition-colors"
            >
              Pricing
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
