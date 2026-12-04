'use client';

import React, { useState } from 'react';
import { Calculator, Check, Share2 } from 'lucide-react';
import {
  MERIT_EXAMS,
  meritRatioLabel,
  projectFinalMerit,
  scaleSecondScore,
  type MeritExam,
} from '@/lib/merit-formula';
import { SITE_CONFIG } from '@/lib/site-config';

export function MeritCalculator() {
  const [exam, setExam] = useState<MeritExam>('IBPS PO');
  const [mainsScore, setMainsScore] = useState<number>(MERIT_EXAMS['IBPS PO'].defaultMains);
  const [secondScore, setSecondScore] = useState<number>(MERIT_EXAMS['IBPS PO'].defaultSecond);
  const [copied, setCopied] = useState(false);

  const config = MERIT_EXAMS[exam];
  const projection = projectFinalMerit(exam, mainsScore, secondScore);
  const { mains: safeMains, second: safeSecond, mainsWeighted, secondWeighted, total: totalMerit } =
    projection;

  const scenarios = config.scenarioDeltas.map((delta) => {
    const simulatedSecond = Math.max(0, Math.min(config.secondMax, safeSecond + delta));
    const simulated = projectFinalMerit(exam, safeMains, simulatedSecond);
    const label = delta === 0 ? 'Current' : `${delta > 0 ? '+' : ''}${delta} marks`;
    return {
      delta,
      label,
      secondScore: simulated.second,
      finalMerit: simulated.total,
    };
  });

  const handleExamChange = (nextExam: MeritExam) => {
    if (nextExam === exam) return;
    setSecondScore((prev) =>
      scaleSecondScore(prev, MERIT_EXAMS[exam].secondMax, MERIT_EXAMS[nextExam].secondMax)
    );
    setMainsScore((prev) => Math.min(MERIT_EXAMS[nextExam].mainsMax, prev));
    setExam(nextExam);
  };

  const handleShare = async () => {
    if (typeof window === 'undefined') return;
    const shareUrl = `${SITE_CONFIG.siteUrl.replace(/\/$/, '')}/calculator`;
    const ratio = meritRatioLabel(exam);
    const summary = [
      `${exam} ${ratio} Final Merit Estimate`,
      `Mains: ${safeMains}/${config.mainsMax} -> ${mainsWeighted.toFixed(2)}/${config.mainsWeight}`,
      `${config.secondShortLabel}: ${safeSecond}/${config.secondMax} -> ${secondWeighted.toFixed(2)}/${config.secondWeight}`,
      `Projected Final Score: ${totalMerit.toFixed(2)}/100`,
      shareUrl,
    ].join('\n');

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${exam} ${ratio} Final Merit Estimate`,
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
      aria-label="Final Merit Calculator"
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
              {MERIT_EXAMS[option].tabLabel}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="calc-mains-score" className="font-semibold text-[#18181B]">
                Mains Marks (out of {config.mainsMax})
              </label>
              <span className="font-mono text-[#52525B] tabular-nums">
                {config.mainsWeight}% weight: {mainsWeighted.toFixed(2)} / {config.mainsWeight}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                id="calc-mains-slider"
                type="range"
                min={0}
                max={config.mainsMax}
                step={0.25}
                value={safeMains}
                onChange={(e) => setMainsScore(Number(e.target.value))}
                aria-label={`Mains score slider out of ${config.mainsMax}`}
                className="flex-1 accent-[#4F46E5] cursor-pointer"
              />
              <input
                id="calc-mains-score"
                type="number"
                min={0}
                max={config.mainsMax}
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
                {config.secondLabel}
              </label>
              <span className="font-mono text-[#52525B] tabular-nums">
                {config.secondWeight}% weight: {secondWeighted.toFixed(2)} / {config.secondWeight}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                id="calc-interview-slider"
                type="range"
                min={0}
                max={config.secondMax}
                step={1}
                value={safeSecond}
                onChange={(e) => setSecondScore(Number(e.target.value))}
                aria-label={`${config.secondShortLabel} score slider out of ${config.secondMax}`}
                className="flex-1 accent-[#0D9488] cursor-pointer"
              />
              <input
                id="calc-interview-score"
                type="number"
                min={0}
                max={config.secondMax}
                step={1}
                value={secondScore}
                onChange={(e) => setSecondScore(Number(e.target.value))}
                className="w-24 px-2.5 py-2 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] text-sm font-mono font-semibold text-[#18181B] text-right tabular-nums focus:outline-none focus:border-[#0D9488]"
              />
            </div>
          </div>

          <p className="text-[11px] text-[#71717A] leading-relaxed">
            {exam === 'SBI PO' ? (
              <>
                Formula: (Mains / 230) × 75 + (Phase III / 50) × 25. Phase III is Group Exercise
                (20) + Interview (30), from SBI advertisement CRPD/PO/2026-27/09. Preliminary marks
                are not included.
              </>
            ) : (
              <>
                Formula: (Mains / 225) × 80 + (Interview / 100) × 20. Check the current year&apos;s
                official IBPS notification for any updated exam pattern or sectional cutoffs.
              </>
            )}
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
                {mainsWeighted.toFixed(2)}{' '}
                <span className="text-xs font-normal text-[#71717A]">/ {config.mainsWeight}</span>
              </span>
            </div>
            <div className="rounded-xl border border-[#E4E4E7] bg-white p-3">
              <span className="text-[11px] text-[#71717A] block">{config.secondShortLabel} Contribution</span>
              <span className="font-mono font-bold text-base text-[#0D9488] tabular-nums">
                {secondWeighted.toFixed(2)}{' '}
                <span className="text-xs font-normal text-[#71717A]">/ {config.secondWeight}</span>
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-[#52525B] block">
              How {exam === 'SBI PO' ? 'Phase III' : 'interview'} swings change your total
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
                  <div className="text-[10px] text-[#71717A]">
                    {row.secondScore}/{config.secondMax}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
