'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  CandidateProfile,
  EvaluationReport,
  PanelSeatId,
  PastAttemptSummary,
  PreInterviewDossier,
  TranscriptEntry,
} from '@/lib/types';
import { SAMPLE_PROFILES, RBI_BANKING_FACTSHEET } from '@/lib/rbi-factsheet';
import { PANELISTS } from '@/lib/panelists';
import { ScorecardView } from '@/components/ScorecardView';
import { SiteFooter } from '@/components/SiteFooter';
import { useAccount } from '@/components/AccountProvider';
import {
  getAttemptHistory,
  getQuestionHistory,
  recordCompletedRoundQuestions,
  saveAttemptToHistory,
} from '@/lib/question-memory';
import {
  getActiveSessionItem,
  removeActiveSessionItem,
  setActiveSessionItem,
} from '@/lib/session-storage';
import { trackFreeDrillComplete } from '@/lib/analytics';
import { Loader2, AlertCircle, Camera, Check } from 'lucide-react';

function buildTranscriptSignature(entries: TranscriptEntry[]): string {
  return entries.map((t) => `${t.id}:${t.speaker}:${t.text.length}`).join('|');
}

function buildAttemptId(signature: string, candidateName: string): string {
  let hash = 0;
  const input = `${candidateName}::${signature}`;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return `attempt_${Math.abs(hash).toString(36)}_${signature.length}`;
}

const REVISION_FACTS: Array<{ label: string; detail: string }> = [
  ...RBI_BANKING_FACTSHEET.flagshipSchemes.slice(0, 4).map((s) => ({
    label: `${s.acronym} · ${s.name}`,
    detail: `${s.keyDetails} (${s.eligibilityOrCap})`,
  })),
  ...RBI_BANKING_FACTSHEET.npaNorms.recoveryMechanisms.slice(0, 3).map((rec) => {
    const [head, ...rest] = rec.split(':');
    return {
      label: head.trim(),
      detail: rest.join(':').trim(),
    };
  }),
];

export default function ReportPage() {
  const router = useRouter();
  const { refreshAccount } = useAccount();

  const [profile, setProfile] = useState<CandidateProfile>(SAMPLE_PROFILES[0]);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [webcamSnapshots, setWebcamSnapshots] = useState<string[]>([]);
  const [dossier, setDossier] = useState<PreInterviewDossier | null>(null);
  const [report, setReport] = useState<EvaluationReport | null>(null);
  const [attemptHistory, setAttemptHistory] = useState<PastAttemptSummary[]>([]);
  const [currentAttemptId, setCurrentAttemptId] = useState<string | null>(null);
  const [isEmptySession, setIsEmptySession] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [deliberationStage, setDeliberationStage] = useState<number>(0);
  const [revisionIdx, setRevisionIdx] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Non-looping deliberation stage (0 -> 4, clamping cleanly at final synthesis)
  useEffect(() => {
    if (!isLoading) return;
    queueMicrotask(() => setDeliberationStage(0));
    const stageTimer = setInterval(() => {
      setDeliberationStage((prev) => (prev < 4 ? prev + 1 : 4));
    }, 2200);
    const factTimer = setInterval(() => {
      setRevisionIdx((prev) => (prev + 1) % REVISION_FACTS.length);
    }, 4500);
    return () => {
      clearInterval(stageTimer);
      clearInterval(factTimer);
    };
  }, [isLoading]);

  const persistAttemptIfEligible = useCallback(
    (
      resolvedReport: EvaluationReport,
      candidateProf: CandidateProfile,
      interviewTranscript: TranscriptEntry[],
      sessionDossier: PreInterviewDossier | null
    ) => {
      if (typeof window === 'undefined') return;
      if (interviewTranscript.length === 0) return;

      const sig = buildTranscriptSignature(interviewTranscript);
      const attemptId = buildAttemptId(sig, candidateProf.name);
      setCurrentAttemptId(attemptId);

      const categoryEntries = Object.entries(resolvedReport.categoryScores || {}) as Array<
        [keyof EvaluationReport['categoryScores'], { score: number; max: number; notApplicable?: boolean }]
      >;
      const topWeaknesses = categoryEntries
        .filter(([, val]) => !val.notApplicable && val.max > 0 && (val.score / val.max) * 100 < 65)
        .map(([key]) => String(key));

      const bluffsDetected = resolvedReport.categoryScores?.honestyAntiBluff?.bluffsDetected || [];
      const historyMeta = getQuestionHistory();

      const summary: PastAttemptSummary = {
        id: attemptId,
        timestamp: Date.now(),
        roundNumber: sessionDossier?.roundNumber || historyMeta.roundCount || 1,
        candidateName: candidateProf.name,
        targetExam: candidateProf.targetExam,
        drillSeat: candidateProf.drillSeat ?? null,
        boardTemperament: candidateProf.boardTemperament ?? 'standard',
        overallScore: resolvedReport.overallScore,
        verdict: resolvedReport.verdict,
        categoryScores: {
          bankingAwareness: resolvedReport.categoryScores?.bankingAwareness?.score || 0,
          personalProfileConviction: resolvedReport.categoryScores?.personalProfileConviction?.score || 0,
          situationalOfficerQualities: resolvedReport.categoryScores?.situationalOfficerQualities?.score || 0,
          honestyAntiBluff: resolvedReport.categoryScores?.honestyAntiBluff?.score || 0,
          communicationAndBodyLanguage: resolvedReport.categoryScores?.communicationAndBodyLanguage?.score || 0,
        },
        topWeaknesses,
        bluffsDetected,
        report: resolvedReport,
        transcript: interviewTranscript,
        profile: candidateProf,
        dossier: sessionDossier,
      };

      const updated = saveAttemptToHistory(summary);
      setAttemptHistory(updated);
    },
    []
  );

  const runEvaluation = useCallback(
    async (
      candidateProf: CandidateProfile,
      interviewTranscript: TranscriptEntry[],
      snapshots: string[],
      sessionDossier: PreInterviewDossier | null
    ) => {
      if (!interviewTranscript || interviewTranscript.length === 0) {
        setIsEmptySession(true);
        setIsLoading(false);
        return;
      }

      setIsEmptySession(false);
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const customKey =
          typeof window !== 'undefined'
            ? localStorage.getItem('ibps_gemini_api_key') ||
              localStorage.getItem('gemini_api_key') ||
              ''
            : '';

        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (customKey) {
          headers['x-gemini-api-key'] = customKey;
        }

        const storedSessionId =
          typeof window !== 'undefined' ? getActiveSessionItem('ibps_session_id') : null;
        const storedStartedAt =
          typeof window !== 'undefined' ? getActiveSessionItem('ibps_session_started_at') : null;
        const parsedStartedAt = storedStartedAt ? Number(storedStartedAt) : NaN;
        const durationSec =
          Number.isFinite(parsedStartedAt) && parsedStartedAt > 0
            ? Math.max(0, Math.round((Date.now() - parsedStartedAt) / 1000))
            : null;

        const res = await fetch('/api/evaluate', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            profile: candidateProf,
            transcript: interviewTranscript,
            webcamSnapshots: snapshots,
            dossier: sessionDossier,
            sessionId: storedSessionId,
            durationSec,
          }),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Evaluation failed with status ${res.status}`);
        }

        const data = await res.json();
        const resolvedReport: EvaluationReport = data.report || data;
        setReport(resolvedReport);
        trackFreeDrillComplete(candidateProf.drillSeat);

        // Cache report in mobile-safe storage bound to this exact transcript signature
        if (typeof window !== 'undefined') {
          removeActiveSessionItem('ibps_session_id');
          removeActiveSessionItem('ibps_session_started_at');
          const transcriptSignature = buildTranscriptSignature(interviewTranscript);
          setActiveSessionItem(
            'ibps_evaluation_report',
            JSON.stringify({ transcriptSignature, report: resolvedReport })
          );
          persistAttemptIfEligible(resolvedReport, candidateProf, interviewTranscript, sessionDossier);
          void refreshAccount();
        }
      } catch (err: unknown) {
        const error = err instanceof Error ? err : new Error(String(err));
        console.error('Error generating scorecard evaluation:', error);
        setErrorMessage(error.message);
      } finally {
        setIsLoading(false);
      }
    },
    [persistAttemptIfEligible, refreshAccount]
  );

  // Load from sessionStorage on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let prof = SAMPLE_PROFILES[0];
    let trans: TranscriptEntry[] = [];
    let snaps: string[] = [];
    let sessDossier: PreInterviewDossier | null = null;

    try {
      const history = getAttemptHistory();
      queueMicrotask(() => setAttemptHistory(history));

      const storedProf = getActiveSessionItem('ibps_candidate_profile');
      if (storedProf) {
        prof = JSON.parse(storedProf);
        queueMicrotask(() => setProfile(prof));
      }

      const storedDossier = getActiveSessionItem('ibps_dossier');
      if (storedDossier) {
        sessDossier = JSON.parse(storedDossier);
        queueMicrotask(() => setDossier(sessDossier));
      }

      const storedTrans = getActiveSessionItem('ibps_transcript');
      if (storedTrans) {
        const parsed = JSON.parse(storedTrans);
        if (Array.isArray(parsed) && parsed.length > 0) {
          trans = parsed;
          queueMicrotask(() => setTranscript(parsed));
        }
      }

      const storedSnaps = getActiveSessionItem('ibps_webcam_snapshots');
      if (storedSnaps) {
        snaps = JSON.parse(storedSnaps);
        queueMicrotask(() => setWebcamSnapshots(snaps));
      }

      // Reuse cached report if its transcript signature matches this exact transcript,
      // or if reopening a DB-saved report without a raw transcript
      const currentSignature = buildTranscriptSignature(trans);
      const cachedReport = getActiveSessionItem('ibps_evaluation_report');
      if (cachedReport) {
        try {
          const parsedRaw = JSON.parse(cachedReport);
          const cachedSig = parsedRaw?.transcriptSignature;
          const parsedReport: EvaluationReport = parsedRaw?.report || parsedRaw;
          if (
            parsedReport &&
            parsedReport.categoryScores &&
            (cachedSig === currentSignature || (trans.length === 0 && !cachedSig))
          ) {
            queueMicrotask(() => {
              setReport(parsedReport);
              setIsLoading(false);
              if (trans.length > 0) {
                persistAttemptIfEligible(parsedReport, prof, trans, sessDossier);
                trackFreeDrillComplete(prof.drillSeat);
              }
            });
            return;
          }
        } catch {}
      }

      if (trans.length === 0) {
        queueMicrotask(() => {
          setIsEmptySession(true);
          setIsLoading(false);
        });
        return;
      }
    } catch (err) {
      console.warn('Error reading from sessionStorage:', err);
    }

    // Trigger fresh evaluation for this transcript
    queueMicrotask(() => {
      void runEvaluation(prof, trans, snaps, sessDossier);
    });
  }, [runEvaluation, persistAttemptIfEligible]);

  const extractQuestionsFromSession = (
    evalReport: EvaluationReport | null,
    transcriptEntries: TranscriptEntry[],
    sessionDossier: PreInterviewDossier | null
  ): string[] => {
    const list: string[] = [];
    if (evalReport?.questionByQuestion) {
      for (const item of evalReport.questionByQuestion) {
        if (item.question?.trim()) {
          list.push(item.question.trim());
        }
      }
    }
    for (const entry of transcriptEntries) {
      if (entry.speaker === 'panelist' && entry.text.includes('?')) {
        list.push(entry.text.trim());
      }
    }
    if (sessionDossier?.currentAffairs) {
      for (const item of sessionDossier.currentAffairs) {
        if (item.headline?.trim()) {
          list.push(item.headline.trim());
        }
      }
    }
    return list;
  };

  const handleRetrySameRound = () => {
    if (typeof window !== 'undefined') {
      // Keep ibps_dossier and ibps_candidate_profile intact for exact angle retry
      removeActiveSessionItem('ibps_evaluation_report');
      removeActiveSessionItem('ibps_transcript');
    }
    router.push('/room');
  };

  const handleNextRound = () => {
    if (typeof window !== 'undefined') {
      const questions = extractQuestionsFromSession(report, transcript, dossier);
      if (questions.length > 0) {
        recordCompletedRoundQuestions(questions);
      }
      removeActiveSessionItem('ibps_evaluation_report');
      removeActiveSessionItem('ibps_transcript');
      removeActiveSessionItem('ibps_dossier');
    }
    router.push('/');
  };

  const handleDrillSeat = (seat: PanelSeatId) => {
    if (typeof window !== 'undefined') {
      const questions = extractQuestionsFromSession(report, transcript, dossier);
      if (questions.length > 0) {
        recordCompletedRoundQuestions(questions);
      }
      sessionStorage.setItem('ibps_pending_drill_seat', String(seat));
      removeActiveSessionItem('ibps_evaluation_report');
      removeActiveSessionItem('ibps_transcript');
      removeActiveSessionItem('ibps_dossier');
    }
    router.push('/');
  };

  const handlePracticeAgain = () => {
    handleNextRound();
  };

  const previousAttempt = attemptHistory.find((a) => a.id !== currentAttemptId);
  const previousScore = previousAttempt ? previousAttempt.overallScore : null;

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#18181B] font-sans selection:bg-[#4F46E5] selection:text-white">
      {/* Board Deliberation Screen */}
      {isLoading && (
        <div className="min-h-screen flex flex-col items-center justify-center p-6">
          <div className="max-w-lg w-full p-6 sm:p-7 rounded-2xl bg-white border border-[#E4E4E7] shadow-[0_8px_30px_rgba(24,24,27,0.06)] space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#0D9488] animate-pulse" />
                  <h2 className="font-display font-bold text-xl text-[#18181B]">
                    Board deliberation in progress
                  </h2>
                </div>
                <p className="text-xs text-[#52525B]">
                  {deliberationStage >= 4
                    ? 'Compiling final 100-mark scorecard & model answers...'
                    : `${profile.name} · ${profile.targetExam} · ${transcript.length} turns`}
                </p>
              </div>
              <div className="w-9 h-9 rounded-full border border-[#E4E4E7] bg-[#FAFAFA] flex items-center justify-center shrink-0">
                <Loader2 className="w-4 h-4 text-[#4F46E5] animate-spin" strokeWidth={1.75} />
              </div>
            </div>

            {/* 4-Panelist Non-Looping Deliberation Checklist */}
            <div className="rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] divide-y divide-[#E4E4E7]">
              {PANELISTS.map((p, idx) => {
                const isDone = idx < deliberationStage;
                const isReviewing = idx === deliberationStage;
                return (
                  <div
                    key={p.seat}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-8 h-8 rounded-lg overflow-hidden shrink-0 border"
                        style={{
                          backgroundColor: p.tileBg,
                          borderColor: p.tileBorder,
                        }}
                      >
                        <Image
                          src={p.avatarSrc}
                          alt={p.name}
                          width={32}
                          height={32}
                          className="w-8 h-8 rounded-lg object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[#18181B] truncate">{p.name}</div>
                        <div className="text-[11px] text-[#71717A] truncate">
                          {p.shortRole} · Seat {p.seat}
                        </div>
                      </div>
                    </div>

                    {isDone ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#0D9488] font-semibold shrink-0">
                        <Check className="w-3.5 h-3.5" strokeWidth={2} />
                        <span>Notes submitted</span>
                      </span>
                    ) : isReviewing ? (
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-[#4F46E5] font-semibold shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5] animate-pulse" />
                        <span>Reviewing notes...</span>
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#A1A1AA] font-mono shrink-0">Waiting</span>
                    )}
                  </div>
                );
              })}
            </div>

            {webcamSnapshots.length > 0 && (
              <div className="flex items-center justify-between text-[#52525B] text-[11px] px-1">
                <span className="flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-[#52525B]" strokeWidth={1.75} />
                  <span>{webcamSnapshots.length} posture frames included</span>
                </span>
                <span className="font-mono text-[#71717A]">
                  {deliberationStage >= 4 ? 'Finalizing' : `Seat ${deliberationStage + 1}/4`}
                </span>
              </div>
            )}

            {/* While the Board Deliberates: Useful Banking Quick Revision */}
            <div className="p-3.5 rounded-xl bg-[#EEF2FF]/60 border border-[#C7D2FE] space-y-1 text-left">
              <div className="text-[10px] font-mono uppercase tracking-wider font-semibold text-[#4F46E5]">
                While the board deliberates · Quick revision
              </div>
              <div className="text-xs font-semibold text-[#18181B]">
                {REVISION_FACTS[revisionIdx].label}
              </div>
              <p className="text-[11px] text-[#52525B] leading-relaxed">
                {REVISION_FACTS[revisionIdx].detail}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Empty Session Screen */}
      {!isLoading && isEmptySession && !report && (
        <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md w-full p-8 rounded-2xl bg-white border border-[#E4E4E7] shadow-[0_8px_30px_rgba(24,24,27,0.06)] space-y-6">
            <div className="w-12 h-12 mx-auto rounded-full border border-[#FDE68A] bg-[#FEFCE8] flex items-center justify-center">
              <AlertCircle className="w-6 h-6 text-[#D97706]" strokeWidth={1.75} />
            </div>
            <div className="space-y-2">
              <h2 className="font-display font-bold text-xl text-[#18181B]">
                No Interview Transcript Recorded
              </h2>
              <p className="text-xs text-[#52525B] leading-relaxed">
                Start and complete a live interview session in the boardroom before generating an official IBPS evaluation scorecard.
              </p>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => router.push('/room')}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-xs transition-colors cursor-pointer"
              >
                Return to Interview Room
              </button>
              <button
                type="button"
                onClick={() => router.push('/')}
                className="py-2.5 px-4 rounded-xl bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] text-xs font-semibold transition-colors cursor-pointer"
              >
                Home
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error Screen with Retry */}
      {!isLoading && !isEmptySession && errorMessage && !report && (
        <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md w-full p-8 rounded-2xl bg-white border border-[#E4E4E7] shadow-[0_8px_30px_rgba(24,24,27,0.06)] space-y-6">
            <div className="w-12 h-12 mx-auto rounded-full border border-[#FECDD3] bg-[#FFF1F2] flex items-center justify-center">
              <AlertCircle className="w-6 h-6 text-[#E11D48]" strokeWidth={1.75} />
            </div>
            <div className="space-y-2">
              <h2 className="font-display font-bold text-xl text-[#18181B]">
                Evaluation Deliberation Error
              </h2>
              <p className="text-xs text-[#52525B] leading-relaxed">{errorMessage}</p>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => runEvaluation(profile, transcript, webcamSnapshots, dossier)}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-xs transition-colors cursor-pointer"
              >
                Retry Evaluation
              </button>
              <button
                type="button"
                onClick={handlePracticeAgain}
                className="py-2.5 px-4 rounded-xl bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] text-xs font-semibold transition-colors cursor-pointer"
              >
                Back to Home
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scorecard View */}
      {!isLoading && report && (
        <ScorecardView
          report={report}
          profile={profile}
          transcript={transcript}
          dossier={dossier}
          previousScore={previousScore}
          onPracticeAgain={handlePracticeAgain}
          onRetrySameRound={handleRetrySameRound}
          onNextRound={handleNextRound}
          onDrillWeakestSeat={handleDrillSeat}
        />
      )}

      {!isLoading && <SiteFooter />}
    </div>
  );
}
