import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { createPageMetadata } from '@/lib/seo';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';

export const metadata: Metadata = createPageMetadata({
  title: 'Guides',
  description:
    'Guides for IBPS and SBI PO interview preparation, including questions with model answers and the official interview format, marks and documents.',
  path: '/guides',
  useDefaultSocialImages: true,
});

const GUIDES = [
  {
    href: '/guides/ibps-sbi-po-interview-format-weightage-documents',
    title: 'IBPS & SBI PO Interview 2026: Format, Marks, Weightage & Documents',
    description:
      'How the IBPS PO (80:20) and SBI PO (GE 20 + Interview 30) interviews are scored, what to carry, and the 2026 dates, from the official notices.',
    updated: '5 December 2026',
  },
  {
    href: '/guides/ibps-sbi-po-interview-questions-answers',
    title: 'IBPS & SBI PO Interview Questions with Model Answers (2026)',
    description:
      'Commonly asked IBPS and SBI PO interview questions with honest model answers: intro, banking, current affairs, situational and stress. Updated 5 Dec 2026.',
    updated: '5 December 2026',
  },
] as const;

export default function GuidesIndexPage() {
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#18181B] flex flex-col">
      <SiteHeader />

      <main
        id="main-content"
        className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8"
      >
        <div className="space-y-2 border-b border-[#E4E4E7] pb-6">
          <p className="text-xs font-mono font-semibold text-[#4F46E5] uppercase tracking-wider">
            Guides
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-[#18181B]">
            Guides
          </h1>
        </div>

        <div className="space-y-4">
          {GUIDES.map((guide) => (
            <article
              key={guide.href}
              className="rounded-2xl border border-[#E4E4E7] bg-white p-6 sm:p-8 space-y-2.5"
            >
              <p className="text-xs text-[#71717A] font-mono">Updated {guide.updated}</p>
              <h2 className="font-display font-bold text-xl text-[#18181B]">
                <Link
                  href={guide.href}
                  className="hover:text-[#4F46E5] transition-colors inline-flex items-center gap-2 group"
                >
                  <span>{guide.title}</span>
                  <ArrowRight
                    className="w-4 h-4 shrink-0 text-[#4F46E5] transition-transform group-hover:translate-x-0.5"
                    strokeWidth={2}
                  />
                </Link>
              </h2>
              <p className="text-sm text-[#3F3F46] leading-relaxed">{guide.description}</p>
            </article>
          ))}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
