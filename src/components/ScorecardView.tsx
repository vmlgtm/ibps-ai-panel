'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  CandidateProfile,
  EvaluationReport,
  PanelSeatId,
  PreInterviewDossier,
  TranscriptEntry,
} from '@/lib/types';
import {
  Printer,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertTriangle,
  Camera,
  ShieldAlert,
  MessageSquare,
  FileText,
  Gauge,
  Newspaper,
  ExternalLink,
  Target,
  Calculator,
  Share2,
  Check,
  Download,
} from 'lucide-react';
import { MERIT_EXAMS, projectFinalMerit, scaleSecondScore } from '@/lib/merit-formula';
import { SITE_CONFIG } from '@/lib/site-config';

interface ScorecardViewProps {
  report: EvaluationReport;
  profile: CandidateProfile;
  transcript: TranscriptEntry[];
  dossier?: PreInterviewDossier | null;
  previousScore?: number | null;
  onPracticeAgain?: () => void;
  onRetrySameRound?: () => void;
  onNextRound?: () => void;
  onDrillWeakestSeat?: (seat: PanelSeatId) => void;
}

export function ScorecardView({
  report,
  profile,
  transcript,
  dossier,
  previousScore = null,
  onPracticeAgain,
  onRetrySameRound,
  onNextRound,
  onDrillWeakestSeat,
}: ScorecardViewProps) {
  // Segmented toggle for right column: 'debrief' (default) vs 'transcript'
  const [rightView, setRightView] = useState<'debrief' | 'transcript'>('debrief');
  const [showStudyBrief, setShowStudyBrief] = useState<boolean>(true);
  const [shareCopied, setShareCopied] = useState<boolean>(false);

  const [calcExam, setCalcExam] = useState<'IBPS PO' | 'SBI PO'>(profile.targetExam);
  const [mainsScore, setMainsScore] = useState<number>(profile.targetExam === 'SBI PO' ? 100 : 90);
  const [phaseIIIScore, setPhaseIIIScore] = useState<number>(() =>
    scaleSecondScore(report.overallScore, 100, MERIT_EXAMS['SBI PO'].secondMax)
  );

  const examConfig = MERIT_EXAMS[calcExam];
  const secondInput = calcExam === 'SBI PO' ? phaseIIIScore : report.overallScore;
  const projection = projectFinalMerit(calcExam, mainsScore, secondInput);
  const clampedMainsScore = projection.mains;
  const mainsWeighted = projection.mainsWeighted;
  const interviewWeighted = projection.secondWeighted;
  const projectedFinalMerit = projection.total;

  // First 2 questions expanded by default
  const [expandedQuestions, setExpandedQuestions] = useState<Record<number, boolean>>({
    0: true,
    1: true,
  });

  const isQuestionExpanded = (idx: number) => {
    if (expandedQuestions[idx] !== undefined) {
      return expandedQuestions[idx];
    }
    return idx < 2;
  };

  const toggleQuestion = (idx: number) => {
    setExpandedQuestions((prev) => ({
      ...prev,
      [idx]: !isQuestionExpanded(idx),
    }));
  };

  const handlePrint = () => {
    window.print();
  };

  const weightageEquivalent = interviewWeighted.toFixed(2);

  const handleShareScorecard = async () => {
    if (typeof window === 'undefined') return;
    const shareUrl = SITE_CONFIG.siteUrl.replace(/\/$/, '');
    const topStrength = report.topStrengths?.[0] ? `\nStrength: ${report.topStrengths[0]}` : '';
    const ratio = `${examConfig.mainsWeight}:${examConfig.secondWeight}`;
    const summaryText = [
      `Merit ${profile.targetExam} Mock Scorecard`,
      `Score: ${report.overallScore}/100 (${report.verdict})`,
      `${calcExam} ${ratio}: ${examConfig.secondShortLabel} ${weightageEquivalent}/${examConfig.secondWeight}${topStrength}`,
      `Practice at ${shareUrl}`,
    ].join('\n');

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Merit ${profile.targetExam} Scorecard — ${report.overallScore}/100`,
          text: summaryText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard?.writeText(summaryText);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSaveScoreCard = () => {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.closePath();
    };

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 1200, 630);

    ctx.strokeStyle = '#E4E4E7';
    ctx.lineWidth = 2;
    roundRect(24, 24, 1152, 582, 24);
    ctx.stroke();

    const dots: Array<[number, number, string]> = [
      [64, 64, '#4F46E5'],
      [82, 64, '#0D9488'],
      [64, 82, '#E11D48'],
      [82, 82, '#D97706'],
    ];
    for (const [cx, cy, color] of dots) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#18181B';
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.fillText('Merit', 102, 82);

    ctx.save();
    ctx.textAlign = 'right';
    ctx.fillStyle = '#71717A';
    ctx.font = '600 18px ui-monospace, SFMono-Regular, monospace';
    const badgeLabel = report.drillSeat
      ? `${profile.targetExam} · Seat ${report.drillSeat} Drill`
      : `${profile.targetExam} · 4-Member Board`;
    ctx.fillText(badgeLabel, 1140, 80);
    ctx.restore();

    ctx.fillStyle = '#FAFAFA';
    roundRect(56, 120, 400, 390, 20);
    ctx.fill();
    ctx.strokeStyle = '#E4E4E7';
    roundRect(56, 120, 400, 390, 20);
    ctx.stroke();

    ctx.fillStyle = '#71717A';
    ctx.font = '600 15px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText('INTERVIEW SCORE', 88, 168);

    const scoreText = String(report.overallScore);
    ctx.fillStyle = '#18181B';
    ctx.font = '800 96px system-ui, -apple-system, sans-serif';
    ctx.fillText(scoreText, 88, 276);
    const scoreWidth = ctx.measureText(scoreText).width;

    ctx.fillStyle = '#71717A';
    ctx.font = '600 28px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText('/ 100', 88 + scoreWidth + 14, 276);

    ctx.fillStyle = '#EEF2FF';
    roundRect(88, 312, 336, 42, 999);
    ctx.fill();
    ctx.fillStyle = '#4F46E5';
    ctx.font = '700 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(report.verdict, 108, 339);

    ctx.fillStyle = '#71717A';
    ctx.font = '600 14px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(
      calcExam === 'SBI PO' ? 'PHASE III 75:25' : 'INTERVIEW 80:20',
      88,
      412
    );
    ctx.fillStyle = '#18181B';
    ctx.font = '700 32px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(`${weightageEquivalent} / ${examConfig.secondWeight}`, 88, 456);

    const categories = [
      { label: 'Banking & Economic Awareness', item: report.categoryScores.bankingAwareness },
      { label: 'Profile & Career Conviction', item: report.categoryScores.personalProfileConviction },
      { label: 'Situational Officer Qualities', item: report.categoryScores.situationalOfficerQualities },
      { label: 'Honesty & Anti-Bluff Integrity', item: report.categoryScores.honestyAntiBluff },
      { label: 'Communication & Composure', item: report.categoryScores.communicationAndBodyLanguage },
    ];

    let rowY = 142;
    for (const cat of categories) {
      const pct = cat.item.max > 0 ? Math.min(1, cat.item.score / cat.item.max) : 0;
      ctx.fillStyle = '#18181B';
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(cat.label, 500, rowY);

      const scoreLabel = cat.item.notApplicable
        ? 'N/A'
        : `${cat.item.score} / ${cat.item.max}`;
      ctx.save();
      ctx.textAlign = 'right';
      ctx.fillStyle = '#52525B';
      ctx.font = '600 17px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(scoreLabel, 1140, rowY);
      ctx.restore();

      ctx.fillStyle = '#F4F4F5';
      roundRect(500, rowY + 14, 640, 12, 6);
      ctx.fill();

      if (!cat.item.notApplicable && pct > 0) {
        ctx.fillStyle = pct >= 0.75 ? '#0D9488' : pct >= 0.5 ? '#D97706' : '#E11D48';
        roundRect(500, rowY + 14, Math.max(12, Math.round(640 * pct)), 12, 6);
        ctx.fill();
      }
      rowY += 76;
    }

    ctx.fillStyle = '#71717A';
    ctx.font = '500 16px system-ui, -apple-system, sans-serif';
    ctx.fillText('Privacy-safe summary · No personal DAF details included', 56, 566);

    ctx.save();
    ctx.textAlign = 'right';
    ctx.fillStyle = '#18181B';
    ctx.font = '700 16px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText('meritboard.in', 1140, 566);
    ctx.restore();

    const link = document.createElement('a');
    link.download = `merit-${profile.targetExam.toLowerCase().replace(/\s+/g, '-')}-scorecard.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  // Verdict theme helper (Crisp Editorial)
  const getVerdictTheme = (verdict: EvaluationReport['verdict'], score: number) => {
    if (verdict === 'Selected (High Merit)' || score >= 75) {
      return {
        label: 'Selected (High Merit)',
        textColor: 'text-[#065F46]',
        badge: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
        dot: 'bg-[#0D9488]',
        bar: 'bg-[#0D9488]',
      };
    }
    if (verdict === 'Selected (Borderline)' || (score >= 60 && score < 75)) {
      return {
        label: 'Selected (Borderline)',
        textColor: 'text-[#92400E]',
        badge: 'bg-[#FEFCE8] text-[#92400E] border-[#FDE68A]',
        dot: 'bg-[#D97706]',
        bar: 'bg-[#D97706]',
      };
    }
    if (verdict === 'Waitlisted' || (score >= 45 && score < 60)) {
      return {
        label: 'Waitlisted',
        textColor: 'text-[#C2410C]',
        badge: 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]',
        dot: 'bg-[#EA580C]',
        bar: 'bg-[#EA580C]',
      };
    }
    return {
      label: 'Needs Improvement',
      textColor: 'text-[#9F1239]',
      badge: 'bg-[#FFF1F2] text-[#9F1239] border-[#FECDD3]',
      dot: 'bg-[#E11D48]',
      bar: 'bg-[#E11D48]',
    };
  };

  // Category progress color helper
  const getCategoryColor = (score: number, max: number) => {
    const pct = max > 0 ? (score / max) * 100 : 0;
    if (pct >= 75) {
      return {
        scoreClass: 'text-[#065F46]',
        barClass: 'bg-[#0D9488]',
      };
    }
    if (pct >= 50) {
      return {
        scoreClass: 'text-[#92400E]',
        barClass: 'bg-[#D97706]',
      };
    }
    return {
      scoreClass: 'text-[#9F1239]',
      barClass: 'bg-[#E11D48]',
    };
  };

  // Question score pill helper
  const getQuestionScorePill = (scoreOutOf10: number) => {
    if (scoreOutOf10 >= 7.5) {
      return 'text-[#065F46] border-[#A7F3D0] bg-[#ECFDF5]';
    }
    if (scoreOutOf10 >= 5) {
      return 'text-[#92400E] border-[#FDE68A] bg-[#FEFCE8]';
    }
    return 'text-[#9F1239] border-[#FECDD3] bg-[#FFF1F2]';
  };

  const verdictTheme = getVerdictTheme(report.verdict, report.overallScore);
  const scoreDelta = previousScore !== null && previousScore !== undefined ? report.overallScore - previousScore : null;

  // Determine weakest seat (< 70%) for optional quick drill button when in Full Board mode
  const weakestDrillSeat: PanelSeatId | null = React.useMemo(() => {
    if (report.drillSeat) return null;
    const candidates: Array<{ seat: PanelSeatId; pct: number }> = [
      {
        seat: 2,
        pct: (report.categoryScores.bankingAwareness.score / report.categoryScores.bankingAwareness.max) * 100,
      },
      {
        seat: 1,
        pct:
          (report.categoryScores.personalProfileConviction.score /
            report.categoryScores.personalProfileConviction.max) *
          100,
      },
      {
        seat: 4,
        pct:
          (report.categoryScores.situationalOfficerQualities.score /
            report.categoryScores.situationalOfficerQualities.max) *
          100,
      },
    ];
    candidates.sort((a, b) => a.pct - b.pct);
    return candidates[0] && candidates[0].pct < 70 ? candidates[0].seat : null;
  }, [report]);

  return (
    <div className="max-w-7xl mx-auto space-y-6 py-6 px-4 sm:px-6">
      {/* Top Brand Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E4E4E7] print:hidden">
        <Link
          href="/"
          className="flex items-center gap-2 hover:opacity-80 transition-opacity"
          aria-label="Back to Merit home"
        >
          <ArrowLeft className="w-4 h-4 text-[#71717A] sm:hidden" strokeWidth={1.75} />
          <span className="grid grid-cols-2 gap-0.5 shrink-0" aria-hidden="true">
            <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5]" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488]" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#E11D48]" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
          </span>
          <span className="font-display font-bold text-lg tracking-tight text-[#18181B]">
            Merit
          </span>
          <span className="hidden sm:inline text-xs text-[#71717A] font-medium">
            IBPS &amp; SBI PO
          </span>
        </Link>
        <div className="text-xs font-mono text-[#71717A]">
          <span className="sm:hidden">Scorecard</span>
          <span className="hidden sm:inline">Executive Scorecard &amp; Board Deliberation</span>
        </div>
      </div>

      {/* Top Executive Header Bar */}
      <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5 sm:p-6 shadow-[0_8px_30px_rgba(24,24,27,0.06)] flex flex-col md:flex-row items-start md:items-center justify-between gap-6 print:border-none print:shadow-none print:p-0 print-paper-card">
        {/* Left: Candidate Info & Semantic Verdict Pill */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display font-bold text-3xl text-[#18181B] tracking-tight">
              {profile.name}
            </h1>
            <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold ${verdictTheme.badge}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${verdictTheme.dot}`} />
              <span>{verdictTheme.label}</span>
            </div>
            {report.drillSeat && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#C7D2FE] bg-[#EEF2FF] text-[#4F46E5] text-[11px] font-mono font-semibold">
                Focused Drill · Seat {report.drillSeat}
              </span>
            )}
          </div>
          <p className="text-xs text-[#52525B] font-normal">
            {profile.targetExam} · {profile.degree} in {profile.stream} · {profile.hometown}, {profile.state}
            {profile.preferredBank ? ` · ${profile.preferredBank}` : ''}
          </p>
        </div>

        {/* Right: Score Display + Mains 80:20 Weightage + Action Buttons */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-4 sm:gap-6 self-stretch md:self-auto justify-between md:justify-end">
          <div className="flex items-center justify-between sm:justify-start gap-5 p-3 sm:px-4 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA]">
            <div>
              <span className="text-[10px] uppercase font-mono tracking-wider text-[#71717A] block">
                Interview score
              </span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className={`font-display font-bold text-4xl sm:text-5xl leading-none tabular-nums ${verdictTheme.textColor}`}>
                  {report.overallScore}
                </span>
                <span className="text-xs text-[#71717A] font-mono">/100</span>
                {scoreDelta !== null && scoreDelta !== 0 && (
                  <span
                    className={`text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded ${
                      scoreDelta > 0
                        ? 'bg-[#ECFDF5] text-[#065F46]'
                        : 'bg-[#FFF1F2] text-[#9F1239]'
                    }`}
                    title={`Compared to previous score (${previousScore}/100)`}
                  >
                    {scoreDelta > 0 ? `+${scoreDelta}` : scoreDelta} vs prev
                  </span>
                )}
              </div>
            </div>

            <div className="border-l border-[#E4E4E7] pl-4 text-right">
              <span className="text-[10px] uppercase font-mono tracking-wider text-[#71717A] block">
                {calcExam === 'SBI PO' ? 'Phase III 75:25' : 'Interview 80:20'}
              </span>
              <div className="text-sm sm:text-base font-mono font-semibold text-[#18181B] tabular-nums mt-0.5">
                {weightageEquivalent}{' '}
                <span className="text-xs text-[#71717A] font-normal">/ {examConfig.secondWeight}</span>
              </div>
            </div>
          </div>

          <div className="w-full md:w-auto flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 print:hidden">
            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleShareScorecard()}
                className="min-h-10 sm:min-h-0 px-3 py-2 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-[#18181B] text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                title="Share or copy scorecard summary"
              >
                {shareCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#0D9488]" strokeWidth={2} />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5 text-[#52525B]" strokeWidth={1.75} />
                    <span>Share</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onRetrySameRound || onPracticeAgain}
                className="min-h-10 sm:min-h-0 px-3 py-2 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-[#18181B] text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                title="Retry this exact round keeping the current interview dossier"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#52525B]" strokeWidth={1.75} />
                <span className="sm:hidden">Retry</span>
                <span className="hidden sm:inline">Retry Same Round</span>
              </button>
              {weakestDrillSeat && onDrillWeakestSeat && (
                <button
                  type="button"
                  onClick={() => onDrillWeakestSeat(weakestDrillSeat)}
                  className="min-h-10 sm:min-h-0 px-3 py-2 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] hover:bg-[#E0E7FF] text-[#4F46E5] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  title={`Practice 1-on-1 with Seat ${weakestDrillSeat} to strengthen your lowest-scoring area`}
                >
                  <Target className="w-3.5 h-3.5 text-[#4F46E5]" strokeWidth={1.75} />
                  <span>Drill Seat {weakestDrillSeat}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveScoreCard}
                className="min-h-10 sm:min-h-0 px-3 py-2 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-[#18181B] text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                title="Download a privacy-safe scorecard image for sharing"
              >
                <Download className="w-3.5 h-3.5 text-[#52525B]" strokeWidth={1.75} />
                <span>Save Card</span>
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="min-h-10 sm:min-h-0 px-3 py-2 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-[#18181B] text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                title="Print official merit evaluation scorecard"
              >
                <Printer className="w-3.5 h-3.5 text-[#52525B]" strokeWidth={1.75} />
                <span>Print</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onNextRound || onPracticeAgain}
              className="w-full sm:w-auto min-h-11 sm:min-h-0 order-first sm:order-last px-3.5 py-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shadow-[0_2px_0_#000] active:translate-y-0.5"
              title="Save questions to exclusion memory and start next round with fresh angles"
            >
              <span>Next Round (Fresh Questions)</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-Column Asymmetric Split (Left: lg:col-span-5, Right: lg:col-span-7) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (80:20 Final Merit Estimator, 5-Category Rubric & Strengths/Fixes) */}
        <div className="lg:col-span-5 space-y-5">
          {/* 0. Interactive Final Merit Estimator (80:20) */}
          <div className="bg-white border border-[#E4E4E7] rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs print-avoid-break print-paper-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-display font-bold text-[#18181B] flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[#4F46E5]" strokeWidth={1.75} />
                <span>
                  Final Merit Estimator ({calcExam === 'SBI PO' ? '75:25' : '80:20'})
                </span>
              </h2>
              <div className="flex items-center p-0.5 bg-[#F4F4F5] border border-[#E4E4E7] rounded-lg text-[10px] font-mono print:hidden">
                <button
                  type="button"
                  onClick={() => {
                    setCalcExam('IBPS PO');
                    setMainsScore((prev) => Math.min(225, prev));
                  }}
                  className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                    calcExam === 'IBPS PO'
                      ? 'bg-white text-[#18181B] shadow-2xs font-semibold'
                      : 'text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  {MERIT_EXAMS['IBPS PO'].shortTabLabel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCalcExam('SBI PO');
                    setMainsScore((prev) => Math.min(MERIT_EXAMS['SBI PO'].mainsMax, prev));
                  }}
                  className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                    calcExam === 'SBI PO'
                      ? 'bg-white text-[#18181B] shadow-2xs font-semibold'
                      : 'text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  {MERIT_EXAMS['SBI PO'].shortTabLabel}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3 text-xs">
                <label htmlFor="mains-score-input" className="text-[#52525B]">
                  Your {calcExam} Mains score
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="mains-score-input"
                    type="number"
                    min={0}
                    max={examConfig.mainsMax}
                    step={0.25}
                    value={clampedMainsScore}
                    onChange={(e) => setMainsScore(Number(e.target.value))}
                    className="w-20 px-2 py-1 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-right font-mono text-base sm:text-xs text-[#18181B] focus:outline-none focus:border-[#4F46E5]"
                  />
                  <span className="text-[11px] font-mono text-[#71717A]">/ {examConfig.mainsMax}</span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={examConfig.mainsMax}
                step={0.5}
                value={clampedMainsScore}
                onChange={(e) => setMainsScore(Number(e.target.value))}
                aria-label={`${calcExam} Mains score slider`}
                className="w-full accent-[#4F46E5] cursor-pointer print:hidden"
              />
            </div>

            {calcExam === 'SBI PO' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <label htmlFor="phase-iii-score-input" className="text-[#52525B]">
                    Phase III (GE 20 + Interview 30)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="phase-iii-score-input"
                      type="number"
                      min={0}
                      max={examConfig.secondMax}
                      step={1}
                      value={projection.second}
                      onChange={(e) => setPhaseIIIScore(Number(e.target.value))}
                      className="w-20 px-2 py-1 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-right font-mono text-base sm:text-xs text-[#18181B] focus:outline-none focus:border-[#0D9488]"
                    />
                    <span className="text-[11px] font-mono text-[#71717A]">/ {examConfig.secondMax}</span>
                  </div>
                </div>
                <p className="text-[10px] text-[#71717A] leading-relaxed">
                  Prefilled from your practice score as a share of 50. Replace it with your actual
                  Group Exercise + Interview marks. Advertisement CRPD/PO/2026-27/09 normalises
                  those 50 marks to 25.
                </p>
              </div>
            )}

            <div className="pt-2 border-t border-[#F4F4F5] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-[11px] font-mono text-[#52525B] space-x-2">
                <span>Mains ({examConfig.mainsWeight}%): <strong className="text-[#18181B]">{mainsWeighted.toFixed(2)}</strong></span>
                <span>+</span>
                <span>{examConfig.secondShortLabel} ({examConfig.secondWeight}%): <strong className="text-[#18181B]">{interviewWeighted.toFixed(2)}</strong></span>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#71717A] block">
                  Projected Final Merit
                </span>
                <span className="font-display font-bold text-xl text-[#18181B] tabular-nums">
                  {projectedFinalMerit.toFixed(2)} <span className="text-xs font-mono text-[#71717A] font-normal">/ 100</span>
                </span>
              </div>
            </div>
          </div>

          {/* 1. Single Unified Rubric Card */}
          <div className="bg-white border border-[#E4E4E7] rounded-2xl p-5 divide-y divide-[#F4F4F5] shadow-2xs print-avoid-break print-paper-card">
            <div className="pb-3.5 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-display font-bold text-[#18181B] tracking-tight">
                  Official 5-Category Rubric
                </h2>
                <p className="text-[11px] text-[#71717A]">Structured 100-mark IBPS evaluation</p>
              </div>
              <span className="text-xs font-mono text-[#52525B]">Total / 100</span>
            </div>

            {/* Category 1: Banking & Economic Awareness /30 */}
            {(() => {
              const item = report.categoryScores.bankingAwareness;
              const isNA = Boolean(item.notApplicable);
              const color = getCategoryColor(item.score, item.max);
              const pct = item.max > 0 ? (item.score / item.max) * 100 : 0;
              return (
                <div className={`py-3.5 space-y-2 first:pt-3.5 ${isNA ? 'opacity-55' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold text-[#18181B]">
                        Banking &amp; economic awareness
                      </h3>
                      <p className="text-[11px] text-[#71717A]">RBI Nominee &amp; Economist questions</p>
                    </div>
                    {isNA ? (
                      <span className="px-2 py-0.5 rounded-md bg-[#F4F4F5] border border-[#E4E4E7] text-[10px] font-mono text-[#71717A] shrink-0">
                        N/A (Drill)
                      </span>
                    ) : (
                      <div className="text-xs font-mono text-right tabular-nums shrink-0">
                        <span className={`font-semibold ${color.scoreClass}`}>{item.score}</span>
                        <span className="text-[#71717A]"> / {item.max}</span>
                      </div>
                    )}
                  </div>
                  {!isNA && (
                    <div className="w-full bg-[#F4F4F5] h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-1.5 rounded-full transition-all duration-300 ${color.barClass}`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  )}
                  <p className="text-xs text-[#52525B] leading-relaxed font-sans">{item.note}</p>
                </div>
              );
            })()}

            {/* Category 2: Profile & Career Conviction /25 */}
            {(() => {
              const item = report.categoryScores.personalProfileConviction;
              const isNA = Boolean(item.notApplicable);
              const color = getCategoryColor(item.score, item.max);
              const pct = item.max > 0 ? (item.score / item.max) * 100 : 0;
              return (
                <div className={`py-3.5 space-y-2 ${isNA ? 'opacity-55' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold text-[#18181B]">
                        Profile &amp; career conviction
                      </h3>
                      <p className="text-[11px] text-[#71717A]">Chairman introductory inquiries</p>
                    </div>
                    {isNA ? (
                      <span className="px-2 py-0.5 rounded-md bg-[#F4F4F5] border border-[#E4E4E7] text-[10px] font-mono text-[#71717A] shrink-0">
                        N/A (Drill)
                      </span>
                    ) : (
                      <div className="text-xs font-mono text-right tabular-nums shrink-0">
                        <span className={`font-semibold ${color.scoreClass}`}>{item.score}</span>
                        <span className="text-[#71717A]"> / {item.max}</span>
                      </div>
                    )}
                  </div>
                  {!isNA && (
                    <div className="w-full bg-[#F4F4F5] h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-1.5 rounded-full transition-all duration-300 ${color.barClass}`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  )}
                  <p className="text-xs text-[#52525B] leading-relaxed font-sans">{item.note}</p>
                </div>
              );
            })()}

            {/* Category 3: Situational Officer Qualities /20 */}
            {(() => {
              const item = report.categoryScores.situationalOfficerQualities;
              const isNA = Boolean(item.notApplicable);
              const color = getCategoryColor(item.score, item.max);
              const pct = item.max > 0 ? (item.score / item.max) * 100 : 0;
              return (
                <div className={`py-3.5 space-y-2 ${isNA ? 'opacity-55' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold text-[#18181B]">
                        Situational officer qualities
                      </h3>
                      <p className="text-[11px] text-[#71717A]">CGM Rural &amp; branch crises</p>
                    </div>
                    {isNA ? (
                      <span className="px-2 py-0.5 rounded-md bg-[#F4F4F5] border border-[#E4E4E7] text-[10px] font-mono text-[#71717A] shrink-0">
                        N/A (Drill)
                      </span>
                    ) : (
                      <div className="text-xs font-mono text-right tabular-nums shrink-0">
                        <span className={`font-semibold ${color.scoreClass}`}>{item.score}</span>
                        <span className="text-[#71717A]"> / {item.max}</span>
                      </div>
                    )}
                  </div>
                  {!isNA && (
                    <div className="w-full bg-[#F4F4F5] h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-1.5 rounded-full transition-all duration-300 ${color.barClass}`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  )}
                  <p className="text-xs text-[#52525B] leading-relaxed font-sans">{item.note}</p>
                </div>
              );
            })()}

            {/* Category 4: Honesty & Anti-Bluff Integrity /15 */}
            {(() => {
              const item = report.categoryScores.honestyAntiBluff;
              const color = getCategoryColor(item.score, item.max);
              const pct = item.max > 0 ? (item.score / item.max) * 100 : 0;
              return (
                <div className="py-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold text-[#18181B]">
                        Honesty &amp; anti-bluff integrity
                      </h3>
                      <p className="text-[11px] text-[#71717A]">Admitting unknowns vs guessing</p>
                    </div>
                    <div className="text-xs font-mono text-right tabular-nums shrink-0">
                      <span className={`font-semibold ${color.scoreClass}`}>{item.score}</span>
                      <span className="text-[#71717A]"> / {item.max}</span>
                    </div>
                  </div>
                  <div className="w-full bg-[#F4F4F5] h-1.5 rounded-full overflow-hidden">
                    <div
                      className={`h-1.5 rounded-full transition-all duration-300 ${color.barClass}`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <p className="text-xs text-[#52525B] leading-relaxed font-sans">{item.note}</p>
                  {item.bluffsDetected?.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-[#FEFCE8] border border-[#FDE68A] text-xs text-[#92400E] space-y-1">
                      <span className="text-[#B45309] flex items-center gap-1.5 font-semibold text-[11px]">
                        <ShieldAlert className="w-3.5 h-3.5" strokeWidth={1.75} />
                        Bluff alerts noted:
                      </span>
                      {item.bluffsDetected.map((bluff, idx) => (
                        <p key={idx} className="text-[#92400E] pl-3.5 text-xs">
                          · {bluff}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Category 5: Communication & Body Language /10 */}
            {(() => {
              const item = report.categoryScores.communicationAndBodyLanguage;
              const color = getCategoryColor(item.score, item.max);
              const pct = item.max > 0 ? (item.score / item.max) * 100 : 0;
              return (
                <div className="pt-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold text-[#18181B]">
                        Communication &amp; body language
                      </h3>
                      <p className="text-[11px] text-[#71717A]">Webcam posture &amp; composure</p>
                    </div>
                    <div className="text-xs font-mono text-right tabular-nums shrink-0">
                      <span className={`font-semibold ${color.scoreClass}`}>{item.score}</span>
                      <span className="text-[#71717A]"> / {item.max}</span>
                    </div>
                  </div>
                  <div className="w-full bg-[#F4F4F5] h-1.5 rounded-full overflow-hidden">
                    <div
                      className={`h-1.5 rounded-full transition-all duration-300 ${color.barClass}`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <p className="text-xs text-[#52525B] leading-relaxed font-sans">{item.note}</p>
                  {item.webcamObservations?.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] text-xs text-[#52525B] space-y-1">
                      <span className="text-[#18181B] flex items-center gap-1.5 font-semibold text-[11px]">
                        <Camera className="w-3.5 h-3.5 text-[#4F46E5]" strokeWidth={1.75} />
                        Webcam observations:
                      </span>
                      {item.webcamObservations.map((obs, idx) => (
                        <p key={idx} className="text-[#52525B] pl-3.5 text-xs">
                          · {obs}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* 2. Delivery & Pacing Card */}
          {report.deliveryMetrics && (
            <div className="bg-white border border-[#E4E4E7] rounded-2xl p-4 space-y-3 shadow-2xs print-avoid-break print-paper-card">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-display font-bold text-[#18181B] flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-[#4F46E5]" strokeWidth={1.75} />
                  <span>Delivery &amp; Pacing</span>
                </h3>
                <span className="px-2 py-0.5 rounded-md bg-[#F4F4F5] border border-[#E4E4E7] text-[10px] font-mono font-semibold text-[#18181B]">
                  {report.deliveryMetrics.pacingLabel}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7]">
                  <span className="text-[10px] text-[#71717A] block">Avg words / answer</span>
                  <span className="text-sm font-mono font-bold text-[#18181B]">
                    {report.deliveryMetrics.avgWordsPerAnswer}
                  </span>
                  <span className="text-[10px] text-[#71717A] ml-1">words</span>
                </div>
                <div className="p-2.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7]">
                  <span className="text-[10px] text-[#71717A] block">Answers recorded</span>
                  <span className="text-sm font-mono font-bold text-[#18181B]">
                    {report.deliveryMetrics.answeredCount}
                  </span>
                  <span className="text-[10px] text-[#71717A] ml-1">
                    ({report.deliveryMetrics.totalCandidateWords} words)
                  </span>
                </div>
              </div>
              {report.deliveryMetrics.fillerCounts.length > 0 && (
                <div className="text-[11px] text-[#52525B] flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[#71717A]">Repeated fillers:</span>
                  {report.deliveryMetrics.fillerCounts.map((f) => (
                    <span
                      key={f.word}
                      className="px-2 py-0.5 rounded-md bg-[#FEFCE8] border border-[#FDE68A] text-[#92400E] font-mono text-[10px]"
                    >
                      &ldquo;{f.word}&rdquo; ×{f.count}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. Strengths & Priority Fixes Card */}
          <div className="bg-white border border-[#E4E4E7] rounded-2xl p-5 space-y-4 shadow-2xs print-avoid-break print-paper-card">
            <div className="space-y-2.5">
              <h3 className="text-xs font-display font-bold text-[#18181B] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#0D9488]" strokeWidth={1.75} />
                <span>Key strengths</span>
              </h3>
              <ul className="space-y-2 text-xs text-[#3F3F46]">
                {report.topStrengths?.map((strength, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-[#0D9488] font-mono text-[10px] mt-0.5 font-semibold">
                      0{idx + 1}
                    </span>
                    <span className="leading-relaxed">{strength}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-[#F4F4F5] pt-4 space-y-2.5">
              <h3 className="text-xs font-display font-bold text-[#18181B] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#D97706]" strokeWidth={1.75} />
                <span>Priority improvements</span>
              </h3>
              <ul className="space-y-2 text-xs text-[#3F3F46]">
                {report.actionItems?.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-[#D97706] font-mono text-[10px] mt-0.5 font-semibold">
                      0{idx + 1}
                    </span>
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 4. Current Affairs & Bank Study Brief */}
          {dossier &&
            ((dossier.currentAffairs && dossier.currentAffairs.length > 0) ||
              dossier.preferredBankBrief) && (
              <div className="bg-white border border-[#E4E4E7] rounded-2xl overflow-hidden shadow-2xs print-avoid-break print-paper-card">
                <button
                  type="button"
                  onClick={() => setShowStudyBrief((prev) => !prev)}
                  className="w-full p-4 flex items-center justify-between text-left hover:bg-[#FAFAFA] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Newspaper className="w-4 h-4 text-[#0D9488]" strokeWidth={1.75} />
                    <span className="text-xs font-display font-bold text-[#18181B]">
                      Current Affairs &amp; Bank Study Brief
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-medium ${
                        dossier.isLiveGrounded
                          ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                          : 'bg-[#F4F4F5] text-[#52525B]'
                      }`}
                    >
                      {dossier.isLiveGrounded ? 'Live Grounded' : 'Reference'}
                    </span>
                    {showStudyBrief ? (
                      <ChevronUp className="w-4 h-4 text-[#71717A]" strokeWidth={1.75} />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#71717A]" strokeWidth={1.75} />
                    )}
                  </div>
                </button>

                {showStudyBrief && (
                  <div className="px-4 pb-4 pt-2 space-y-3 border-t border-[#F4F4F5] text-xs">
                    {dossier.preferredBankBrief && (
                      <div className="p-3 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-1">
                        <span className="text-[11px] font-semibold text-[#18181B] block">
                          {dossier.preferredBankBrief.bankName}
                        </span>
                        <p className="text-[11px] text-[#52525B]">
                          HQ: {dossier.preferredBankBrief.headquarters} · Head:{' '}
                          {dossier.preferredBankBrief.mdAndCeo}
                        </p>
                        {dossier.preferredBankBrief.recentHighlights?.map((h, hi) => (
                          <p key={hi} className="text-[11px] text-[#3F3F46]">
                            · {h}
                          </p>
                        ))}
                      </div>
                    )}

                    {dossier.currentAffairs?.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono text-[#71717A]">
                          <span>{item.dateWindow}</span>
                          <span>Seat {item.targetSeat}</span>
                        </div>
                        <p className="font-semibold text-[#18181B] leading-snug">{item.headline}</p>
                        <ul className="space-y-0.5 text-[11px] text-[#52525B]">
                          {item.verifiedFacts.map((fact, fi) => (
                            <li key={fi}>· {fact}</li>
                          ))}
                        </ul>
                        {item.sourceUrl && (
                          <a
                            href={item.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-[#4F46E5] hover:underline pt-0.5 font-medium"
                          >
                            <span>{item.sourceTitle || 'Read verified source'}</span>
                            <ExternalLink className="w-3 h-3" strokeWidth={1.75} />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
        </div>

        {/* Right Column (Question-by-Question Debrief & Raw Transcript) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[#E4E4E7] print:hidden">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-display font-bold text-[#18181B]">
                Question-by-Question Debrief
              </h2>
              <span className="text-xs px-2 py-0.5 rounded-full bg-[#F4F4F5] text-[#52525B] font-mono font-medium">
                {report.questionByQuestion?.length || 0}
              </span>
            </div>

            <div className="flex items-center p-0.5 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setRightView('debrief')}
                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                  rightView === 'debrief'
                    ? 'bg-white text-[#18181B] font-semibold shadow-2xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                <FileText className="w-3 h-3" strokeWidth={1.75} />
                <span>Debrief</span>
              </button>
              <button
                type="button"
                onClick={() => setRightView('transcript')}
                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                  rightView === 'transcript'
                    ? 'bg-white text-[#18181B] font-semibold shadow-2xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                <MessageSquare className="w-3 h-3" strokeWidth={1.75} />
                <span>Raw transcript ({transcript.length})</span>
              </button>
            </div>
          </div>

          {rightView === 'debrief' && (
            <div className="space-y-4">
              {report.questionByQuestion?.length ? (
                report.questionByQuestion.map((q, idx) => {
                  const isExpanded = isQuestionExpanded(idx);
                  const pillClass = getQuestionScorePill(q.scoreOutOf10);
                  return (
                    <div
                      key={idx}
                      className="rounded-2xl border border-[#E4E4E7] bg-white overflow-hidden transition-colors shadow-2xs print-avoid-break print-paper-card"
                    >
                      <button
                        type="button"
                        onClick={() => toggleQuestion(idx)}
                        className="w-full p-4 flex items-start justify-between gap-4 text-left hover:bg-[#FAFAFA] transition-colors cursor-pointer"
                      >
                        <div className="space-y-1 pr-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono text-[#71717A]">
                              Question {idx + 1} · {q.askedBy}
                            </span>
                          </div>
                          <h4 className="text-sm font-semibold text-[#18181B] leading-snug">
                            {q.question}
                          </h4>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className={`text-xs tabular-nums font-semibold px-2.5 py-1 rounded-lg border ${pillClass}`}>
                            {q.scoreOutOf10}{' '}
                            <span className="text-[#71717A] font-normal">/ 10</span>
                          </div>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-[#71717A]" strokeWidth={1.75} />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-[#71717A]" strokeWidth={1.75} />
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-4 pb-4 pt-3 space-y-3 text-xs border-t border-[#F4F4F5] animate-fade-in">
                          <div className="p-3 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-1">
                            <span className="text-[11px] font-semibold text-[#52525B] block">
                              Your response
                            </span>
                            <p className="text-[#18181B] italic font-sans leading-relaxed">
                              {q.candidateAnswer || '(Candidate was silent or response unrecorded)'}
                            </p>
                          </div>

                          <div className="space-y-1">
                            <span className="text-[11px] font-semibold text-[#52525B] block">
                              Panel critique
                            </span>
                            <p className="text-[#3F3F46] font-sans leading-relaxed">
                              {q.critique}
                            </p>
                          </div>

                          <div className="border-l-2 border-[#0D9488] bg-[#ECFDF5]/60 pl-3.5 py-2.5 pr-3 rounded-r-xl text-[#18181B] border border-[#A7F3D0]/70 space-y-1">
                            <span className="text-[11px] font-semibold text-[#065F46] block">
                              Ideal panel response
                            </span>
                            <p className="text-[#18181B] font-sans leading-relaxed">
                              {q.idealModelAnswer}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center text-[#71717A] bg-white rounded-2xl border border-[#E4E4E7] text-xs">
                  No detailed question-by-question breakdown was returned by the evaluator.
                </div>
              )}
            </div>
          )}

          {rightView === 'transcript' && (
            <div className="space-y-2.5">
              {transcript.map((entry) => (
                <div
                  key={entry.id}
                  className={`p-3.5 rounded-2xl border text-xs ${
                    entry.speaker === 'candidate'
                      ? 'bg-[#EEF2FF] border-[#C7D2FE] ml-3 sm:ml-8 text-[#18181B]'
                      : entry.speaker === 'panelist'
                      ? 'bg-white border-[#E4E4E7] mr-3 sm:mr-8 text-[#3F3F46]'
                      : 'bg-[#F4F4F5] border-[#E4E4E7] text-[#71717A] text-center italic'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[12px] font-semibold text-[#18181B]">
                      {entry.speakerName}
                    </span>
                    <span className="text-[10px] text-[#71717A] font-mono">
                      {new Date(entry.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="leading-relaxed font-sans">{entry.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <p className="text-[11px] text-[#71717A] text-center pt-2">
        Practice evaluation only — verify all banking norms and RBI figures against official circulars.
      </p>
    </div>
  );
}
