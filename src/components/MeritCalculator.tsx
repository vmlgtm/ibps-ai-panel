'use client';

import React, { useState } from 'react';
import { Calculator, Check, Share2 } from 'lucide-react';
import { SITE_CONFIG } from '@/lib/site-config';

type ExamType = 'IBPS PO' | 'SBI PO';

const EXAM_CONFIG: Record<ExamType, { mainsMax: number; defaultMains: number; label: string }> = {
  'IBPS PO': { mainsMax: 225, defaultMains: 95, label: 'IBPS PO (/225)' },
  'SBI PO': { mainsMax: 250, defaultMains: 105, label: 'SBI PO (/250)' },
};

export function MeritCalculator() {
  const [exam, setExam] = useState<ExamType>('IBPS PO');
  const [mainsScore, setMainsScore] = useState<number>(EXAM_CONFIG['IBPS PO'].defaultMains);
  const [interviewScore, setInterviewScore] = useState<number>(72);
  const [copied, setCopied] = useState(false);

  const mainsMax = EXAM_CONFIG[exam].mainsMax;
  const safeMains = Math.max(0, Math.min(mainsMax, Number.isFinite(mainsScore) ? mainsScore : 0));
  const safeInterview = Math.max(0, Math.min(100, Number.isFinite(interviewScore) ? interviewScore : 0));

  const mainsWeighted = (safeMains / mainsMax) * 80;
  const interviewWeighted = (safeInterview / 100) * 20;
  const totalMerit = mainsWeighted + interviewWeighted;

  const scenarios = [
    { delta: -10, label: '-10 marks' },
    { delta: 0, label: 'Current' },
    { delta: 15, label: '+15 marks' },
    { delta: 25, label: '+25 marks' },
  ].map((row) => {
    const simulatedInterview = Math.max(0, Math.min(100, safeInterview + row.delta));
    const simulatedWeighted = (simulatedInterview / 100) * 20;
    return {
      ...row,
      interviewScore: simulatedInterview,
      finalMerit: mainsWeighted + simulatedWeighted,
    };
  });

  const handleExamChange = (nextExam: ExamType) => {
    setExam(nextExam);
    setMainsScore((prev) => Math.min(EXAM_CONFIG[nextExam].mainsMax, prev));
  };

  const handleShare = async () => {
    if (typeof window === 'undefined') return;
    const shareUrl = `${SITE_CONFIG.siteUrl.replace(/\/$/, '')}/calculator`;
    const summary = [
      `${exam} 80:20 Final Merit Estimate`,
      `Mains: ${safeMains}/${mainsMax} -> ${mainsWeighted.toFixed(2)}/80`,
      `Interview: ${safeInterview}/100 -> ${interviewWeighted.toFixed(2)}/20`,
      `Projected Final Score: ${totalMerit.toFixed(2)}/100`,
      shareUrl,
    ].join('\n');

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${exam} 80:20 Final Merit Estimate`,
          text: summary,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard?.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <section
      aria-label="80:20 Final Merit Calculator"
      className="rounded-2xl border border-[#E4E4E7] bg-white p-5 sm:p-7 shadow-[0_8px_30px_rgba(24,24,27,0.06)] space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F4F4F5]">
        <div className="flex items-center gap-2">
          <Calculator className="w-4 h-4 text-[#4F46E5]" strokeWidth={1.75} />
          <h2 className="font-display font-bold text-lg text-[#18181B]">
            Score Estimator
          </h2>
        </div>

        <div className="flex items-center p-1 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-xs font-mono">
          {(['IBPS PO', 'SBI PO'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => handleExamChange(option)}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                exam === option
                  ? 'bg-white text-[#18181B] shadow-2xs font-semibold'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              {EXAM_CONFIG[option].label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="calc-mains-score" className="font-semibold text-[#18181B]">
                Mains Marks (out of {mainsMax})
              </label>
              <span className="font-mono text-[#52525B] tabular-nums">
                80% weight: {mainsWeighted.toFixed(2)} / 80
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                id="calc-mains-slider"
                type="range"
                min={0}
                max={mainsMax}
                step={0.25}
                value={safeMains}
                onChange={(e) => setMainsScore(Number(e.target.value))}
                aria-label={`Mains score slider out of ${mainsMax}`}
                className="flex-1 accent-[#4F46E5] cursor-pointer"
              />
              <input
                id="calc-mains-score"
                type="number"
                min={0}
                max={mainsMax}
                step={0.25}
                value={mainsScore}
                onChange={(e) => setMainsScore(Number(e.target.value))}
                className="w-24 px-2.5 py-2 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] text-sm font-mono font-semibold text-[#18181B] text-right tabular-nums focus:outline-none focus:border-[#4F46E5]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="calc-interview-score" className="font-semibold text-[#18181B]">
                Interview Score (out of 100)
              </label>
              <span className="font-mono text-[#52525B] tabular-nums">
                20% weight: {interviewWeighted.toFixed(2)} / 20
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                id="calc-interview-slider"
                type="range"
                min={0}
                max={100}
                step={1}
                value={safeInterview}
                onChange={(e) => setInterviewScore(Number(e.target.value))}
                aria-label="Interview score slider out of 100"
                className="flex-1 accent-[#0D9488] cursor-pointer"
              />
              <input
                id="calc-interview-score"
                type="number"
                min={0}
                max={100}
                step={1}
                value={interviewScore}
                onChange={(e) => setInterviewScore(Number(e.target.value))}
                className="w-24 px-2.5 py-2 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] text-sm font-mono font-semibold text-[#18181B] text-right tabular-nums focus:outline-none focus:border-[#0D9488]"
              />
            </div>
          </div>

          <p className="text-[11px] text-[#71717A] leading-relaxed">
            Formula: (Mains / {mainsMax}) × 80 + (Interview / 100) × 20. Check the current year&apos;s
            official IBPS or SBI notification for any updated exam pattern or sectional cutoffs.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#71717A] block">
                Projected Final Merit
              </span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="font-display font-bold text-4xl sm:text-5xl text-[#18181B] tabular-nums">
                  {totalMerit.toFixed(2)}
                </span>
                <span className="text-sm font-mono text-[#71717A]">/ 100</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleShare()}
              className="px-3 py-1.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-xs font-medium text-[#18181B] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#0D9488]" strokeWidth={2} />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-[#52525B]" strokeWidth={1.75} />
                  <span>Share</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl border border-[#E4E4E7] bg-white p-3">
              <span className="text-[11px] text-[#71717A] block">Mains Contribution</span>
              <span className="font-mono font-bold text-base text-[#4F46E5] tabular-nums">
                {mainsWeighted.toFixed(2)} <span className="text-xs font-normal text-[#71717A]">/ 80</span>
              </span>
            </div>
            <div className="rounded-xl border border-[#E4E4E7] bg-white p-3">
              <span className="text-[11px] text-[#71717A] block">Interview Contribution</span>
              <span className="font-mono font-bold text-base text-[#0D9488] tabular-nums">
                {interviewWeighted.toFixed(2)} <span className="text-xs font-normal text-[#71717A]">/ 20</span>
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-[#52525B] block">
              How interview swings change your total
            </span>
            <div className="grid grid-cols-4 gap-1.5 text-center">
              {scenarios.map((row) => (
                <div
                  key={row.label}
                  className={`rounded-lg border px-1.5 py-1.5 ${
                    row.delta === 0
                      ? 'border-[#C7D2FE] bg-[#EEF2FF]'
                      : 'border-[#E4E4E7] bg-white'
                  }`}
                >
                  <div className="text-[10px] font-mono text-[#71717A]">{row.label}</div>
                  <div className="text-xs font-mono font-bold text-[#18181B] tabular-nums">
                    {row.finalMerit.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-[#71717A]">{row.interviewScore}/100</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
