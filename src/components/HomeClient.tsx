'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { InAppBrowserBanner } from '@/components/InAppBrowserBanner';
import {
  mapAccountProfileToCandidateProfile,
  useAccount,
} from '@/components/AccountProvider';
import { authClient } from '@/lib/auth/client';
import { getOrCreateClientDeviceId } from '@/lib/device-id';
import {
  getActiveSessionItem,
  removeActiveSessionItem,
  setActiveSessionItem,
} from '@/lib/session-storage';
import {
  CandidateProfile,
  EMPTY_CANDIDATE_PROFILE,
  PanelSeatId,
  PastAttemptSummary,
  PreInterviewDossier,
} from '@/lib/types';
import { PSU_BANK_OPTIONS } from '@/lib/rbi-factsheet';
import { PANELISTS, PANELISTS_BY_SEAT } from '@/lib/panelists';
import {
  clearAttemptHistory,
  deriveWeaknessProfile,
  getAttemptHistory,
  getQuestionHistory,
  mergeAttemptHistories,
  resetQuestionHistory,
  QuestionHistory,
} from '@/lib/question-memory';
import {
  Key,
  BookOpen,
  ArrowRight,
  Upload,
  Check,
  AlertCircle,
  X,
  ChevronDown,
  ChevronUp,
  Loader2,
  SlidersHorizontal,
  FileText,
  History,
  Flame,
  Newspaper,
  Target,
  Trash2,
  ShieldAlert,
  RotateCcw,
  Save,
} from 'lucide-react';

const IS_DEV = process.env.NODE_ENV === 'development';

export function HomeClient({ pricingSection }: { pricingSection?: React.ReactNode }) {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const {
    account,
    loading: accountLoading,
    hasSavedDaf,
    refreshAccount,
    updateProfileOptimistic,
  } = useAccount();

  // Candidate Profile State
  const [profile, setProfile] = useState<CandidateProfile>(EMPTY_CANDIDATE_PROFILE);
  const [savingDaf, setSavingDaf] = useState(false);
  const [dafSavedNotice, setDafSavedNotice] = useState<string | null>(null);
  const hydratedUserIdRef = useRef<string | null>(null);
  const hydratedGuestRef = useRef<boolean>(false);
  const pendingDrillSeatRef = useRef<PanelSeatId | null>(null);

  // Progressive Disclosure Drawers
  const [showDafDrawer, setShowDafDrawer] = useState(false);
  const [viewMode, setViewMode] = useState<'bio' | 'grid'>('bio');
  const [showBoardSettings, setShowBoardSettings] = useState(false);

  // Resume Auto-Fill State
  const [showResumeDrawer, setShowResumeDrawer] = useState(false);
  const [resumeText, setResumeText] = useState('');
  const [isParsingResume, setIsParsingResume] = useState(false);
  const [resumeParseSuccess, setResumeParseSuccess] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);

  // Settings & Reference Modals
  const [apiKeyModalOpen, setApiKeyModalOpen] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [keySavedToast, setKeySavedToast] = useState(false);
  const [cheatSheetOpen, setCheatSheetOpen] = useState(false);

  // Entering Interview Room State
  const [isPreparing, setIsPreparing] = useState(false);
  const [preparationStep, setPreparationStep] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [acceptedDisclaimer, setAcceptedDisclaimer] = useState(false);
  const [disclaimerHighlight, setDisclaimerHighlight] = useState(false);

  // Question Memory, Attempt History & Round Rotation State
  const [questionHistory, setQuestionHistory] = useState<QuestionHistory>({
    roundCount: 1,
    pastQuestions: [],
  });
  const [localAttempts, setLocalAttempts] = useState<PastAttemptSummary[]>([]);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);

  // Load custom key, past question history, attempt history & pending drill seat on mount
  useEffect(() => {
    const savedKey = localStorage.getItem('ibps_gemini_api_key');
    const savedDisclaimer =
      localStorage.getItem('ibps_ai_disclaimer_accepted') === 'true' ||
      sessionStorage.getItem('ibps_ai_disclaimer_accepted') === 'true';
    const history = getQuestionHistory();
    const attempts = getAttemptHistory();
    const pendingDrill = sessionStorage.getItem('ibps_pending_drill_seat');
    if (pendingDrill) {
      sessionStorage.removeItem('ibps_pending_drill_seat');
    }

    queueMicrotask(() => {
      setIsPreparing(false);
      setPreparationStep('');
      if (typeof window !== 'undefined' && window.innerWidth < 640) {
        setViewMode('grid');
      }
      if (savedKey) {
        setGeminiApiKey(savedKey);
      }
      if (savedDisclaimer) {
        setAcceptedDisclaimer(true);
      }
      setQuestionHistory(history);
      setLocalAttempts(attempts);
      if (pendingDrill) {
        const seatNum = Number(pendingDrill);
        if (seatNum >= 1 && seatNum <= 4) {
          pendingDrillSeatRef.current = seatNum as PanelSeatId;
          setProfile((prev) => ({ ...prev, drillSeat: seatNum as PanelSeatId }));
        }
      }
    });

    return () => {
      setIsPreparing(false);
      setPreparationStep('');
    };
  }, []);

  // Hydrate candidate profile from saved account DAF (when signed in) or active draft (when guest)
  useEffect(() => {
    if (sessionPending) return;

    const userId = session?.user?.id ?? null;

    if (userId) {
      if (accountLoading || !account || account.user.id !== userId) {
        return;
      }
      if (hydratedUserIdRef.current === userId) {
        return;
      }
      hydratedUserIdRef.current = userId;
      hydratedGuestRef.current = false;

      const mapped = mapAccountProfileToCandidateProfile(
        account.profile,
        account.user.name || session?.user?.name
      );

      queueMicrotask(() => {
        setProfile((prev) => ({
          ...mapped,
          drillSeat: prev.drillSeat ?? pendingDrillSeatRef.current ?? null,
        }));
        if (!hasSavedDaf) {
          setShowDafDrawer(true);
        }
      });
      return;
    }

    hydratedUserIdRef.current = null;
    if (hydratedGuestRef.current) return;
    hydratedGuestRef.current = true;

    const savedDraft = getActiveSessionItem('ibps_candidate_profile');
    if (savedDraft) {
      try {
        const parsed = JSON.parse(savedDraft) as Partial<CandidateProfile>;
        if (parsed && typeof parsed === 'object') {
          queueMicrotask(() => {
            setProfile((prev) => ({
              ...EMPTY_CANDIDATE_PROFILE,
              ...parsed,
              drillSeat: prev.drillSeat ?? pendingDrillSeatRef.current ?? parsed.drillSeat ?? null,
            }));
          });
        }
      } catch {
        // Ignore malformed draft
      }
    }
  }, [sessionPending, session?.user?.id, session?.user?.name, account, accountLoading, hasSavedDaf]);

  const syncProfileToAccount = useCallback(
    async (targetProfile: CandidateProfile): Promise<boolean> => {
      if (!session?.user) return false;
      try {
        const res = await fetch('/api/account', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: targetProfile.name,
            degree: targetProfile.degree,
            stream: targetProfile.stream,
            graduationYear: targetProfile.graduationYear,
            hometown: targetProfile.hometown,
            state: targetProfile.state,
            targetExam: targetProfile.targetExam,
            preferredBank: targetProfile.preferredBank,
            careerStatus: targetProfile.careerStatus,
            gapOrWorkDetails: targetProfile.gapOrWorkDetails,
            hobbies: targetProfile.hobbies,
            resumeHighlights: targetProfile.resumeHighlights,
            languagePref: targetProfile.languagePref,
            sessionMode: targetProfile.sessionMode,
            boardTemperament: targetProfile.boardTemperament,
          }),
        });
        if (!res.ok) return false;
        const json = await res.json().catch(() => null);
        if (json?.profile) {
          updateProfileOptimistic(json.profile);
        }
        return true;
      } catch {
        return false;
      }
    },
    [session?.user, updateProfileOptimistic]
  );

  const handleSaveDaf = async () => {
    setDafSavedNotice(null);
    setActiveSessionItem('ibps_candidate_profile', JSON.stringify(profile));
    if (!session?.user) {
      setDafSavedNotice('Saved on this device');
      setTimeout(() => setDafSavedNotice(null), 2500);
      return;
    }
    setSavingDaf(true);
    try {
      const ok = await syncProfileToAccount(profile);
      setDafSavedNotice(ok ? 'Saved to your account' : 'Could not sync right now');
      setTimeout(() => setDafSavedNotice(null), 2500);
    } finally {
      setSavingDaf(false);
    }
  };

  const attemptHistory = useMemo(
    () => mergeAttemptHistories(localAttempts, account?.attempts ?? [], profile),
    [localAttempts, account?.attempts, profile]
  );

  useEffect(() => {
    if (!historyModalOpen) return;
    queueMicrotask(() => {
      setLocalAttempts(getAttemptHistory());
    });
    if (session?.user) {
      void refreshAccount();
    }
  }, [historyModalOpen, session?.user, refreshAccount]);

  const weaknessProfile = React.useMemo(
    () => deriveWeaknessProfile(attemptHistory),
    [attemptHistory]
  );

  const handleClearAttemptHistory = () => {
    clearAttemptHistory();
    setLocalAttempts([]);
  };

  const handleOpenPastAttempt = (attempt: PastAttemptSummary) => {
    if (!attempt.report?.categoryScores) return;
    const signature = attempt.transcript
      .map((t) => `${t.id}:${t.speaker}:${t.text.length}`)
      .join('|');
    setActiveSessionItem('ibps_candidate_profile', JSON.stringify(attempt.profile));
    setActiveSessionItem('ibps_transcript', JSON.stringify(attempt.transcript));
    if (attempt.dossier) {
      setActiveSessionItem('ibps_dossier', JSON.stringify(attempt.dossier));
    } else {
      removeActiveSessionItem('ibps_dossier');
    }
    setActiveSessionItem(
      'ibps_evaluation_report',
      JSON.stringify({ transcriptSignature: signature, report: attempt.report })
    );
    removeActiveSessionItem('ibps_webcam_snapshots');
    setHistoryModalOpen(false);
    router.push('/report');
  };

  const handleResetMemory = () => {
    resetQuestionHistory();
    setQuestionHistory({ roundCount: 1, pastQuestions: [] });
  };

  const handleSaveApiKey = () => {
    if (geminiApiKey.trim()) {
      localStorage.setItem('ibps_gemini_api_key', geminiApiKey.trim());
    } else {
      localStorage.removeItem('ibps_gemini_api_key');
    }
    setKeySavedToast(true);
    setTimeout(() => setKeySavedToast(false), 2000);
    setApiKeyModalOpen(false);
  };

  const handleAutoFillFromResume = async () => {
    if (!resumeText.trim()) {
      setResumeError('Please paste your resume or biographical summary first.');
      return;
    }

    try {
      setIsParsingResume(true);
      setResumeError(null);
      setResumeParseSuccess(false);

      const customKey = localStorage.getItem('ibps_gemini_api_key');
      const deviceId = getOrCreateClientDeviceId();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (customKey) {
        headers['x-gemini-api-key'] = customKey;
      }
      if (deviceId) {
        headers['x-device-id'] = deviceId;
      }

      const res = await fetch('/api/dossier', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'parse_resume',
          resumeText,
        }),
      });

      if (res.status === 401) {
        router.push('/auth/sign-in?redirectTo=/');
        return;
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to auto-fill DAF from resume');
      }

      const data = await res.json();
      if (data.extractedProfile) {
        const nextProfile: CandidateProfile = {
          ...profile,
          ...data.extractedProfile,
          resumeHighlights: data.resumeHighlights || profile.resumeHighlights,
        };
        setProfile(nextProfile);
        setActiveSessionItem('ibps_candidate_profile', JSON.stringify(nextProfile));
        if (session?.user) {
          void syncProfileToAccount(nextProfile);
        }
        setResumeParseSuccess(true);
      }
    } catch (err: unknown) {
      console.error(err);
      setResumeError(err instanceof Error ? err.message : 'Error extracting resume info');
    } finally {
      setIsParsingResume(false);
    }
  };

  const handleEnterInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setErrorCode(null);

    if (!profile.name.trim() || !profile.degree.trim() || !profile.hometown.trim()) {
      setErrorMessage('Please fill in your Name, Degree, and Hometown.');
      setShowDafDrawer(true);
      return;
    }

    if (!acceptedDisclaimer) {
      setDisclaimerHighlight(true);
      return;
    }

    try {
      setIsPreparing(true);
      setPreparationStep('Saving candidate profile...');

      const effectiveProfile: CandidateProfile =
        !session?.user && profile.drillSeat === 1
          ? { ...profile, isFreeTrial: true, sessionMode: 'quick' }
          : profile;

      removeActiveSessionItem('ibps_evaluation_report');
      removeActiveSessionItem('ibps_transcript');
      removeActiveSessionItem('ibps_webcam_snapshots');
      setActiveSessionItem('ibps_candidate_profile', JSON.stringify(effectiveProfile));
      if (session?.user) {
        void syncProfileToAccount(effectiveProfile);
      }

      setPreparationStep('Panelists reviewing profile & generating dossier...');

      const customKey = localStorage.getItem('ibps_gemini_api_key');
      const deviceId = getOrCreateClientDeviceId();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (customKey) {
        headers['x-gemini-api-key'] = customKey;
      }
      if (deviceId) {
        headers['x-device-id'] = deviceId;
      }

      const res = await fetch('/api/dossier', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'generate_dossier',
          profile: effectiveProfile,
          pastQuestions: questionHistory.pastQuestions,
          roundNumber: questionHistory.roundCount,
          weaknessFocus: weaknessProfile.summaryLines,
        }),
      });

      if (res.status === 401) {
        router.push('/auth/sign-in?redirectTo=/');
        return;
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        if (err.code) {
          setErrorCode(err.code);
        }
        throw new Error(err.error || 'Failed to generate boardroom dossier');
      }

      const data = await res.json();
      const dossier: PreInterviewDossier = data.dossier;

      setActiveSessionItem('ibps_dossier', JSON.stringify(dossier));
      router.push('/room');
    } catch (err: unknown) {
      console.error(err);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to prepare your interview session. Please try again.'
      );
      setIsPreparing(false);
      setPreparationStep('');
    }
  };

  const selectedPanelist = profile.drillSeat ? PANELISTS_BY_SEAT[profile.drillSeat] : null;
  const hasDafDetails = Boolean(profile.degree.trim() && profile.hometown.trim());

  return (
    <div
      className="min-h-screen bg-white text-[#18181B] flex flex-col selection:bg-[#4F46E5] selection:text-white"
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 50% -15%, rgba(129, 140, 248, 0.14), rgba(251, 146, 60, 0.08) 42%, rgba(255,255,255,0) 70%)',
      }}
    >
      <InAppBrowserBanner context="general" />

      {/* Unified Header */}
      <SiteHeader
        showStartCta={false}
        mobileMenuExtra={(closeMenu) => (
          <>
            <button
              type="button"
              onClick={() => {
                closeMenu();
                setHistoryModalOpen(true);
              }}
              className="w-full min-h-11 px-3 rounded-xl flex items-center justify-between text-sm font-medium text-[#18181B] hover:bg-[#F4F4F5] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#52525B]" strokeWidth={1.75} />
                <span>Saved Attempts (History)</span>
              </span>
              {attemptHistory.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#EEF2FF] text-xs font-mono font-semibold text-[#4F46E5]">
                  {attemptHistory.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                closeMenu();
                setCheatSheetOpen(true);
              }}
              className="w-full min-h-11 px-3 rounded-xl flex items-center gap-2 text-sm font-medium text-[#18181B] hover:bg-[#F4F4F5] transition-colors cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-[#52525B]" strokeWidth={1.75} />
              <span>RBI &amp; Banking Quick Reference</span>
            </button>

            {IS_DEV && (
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  setApiKeyModalOpen(true);
                }}
                className="w-full min-h-11 px-3 rounded-xl flex items-center justify-between text-sm font-medium text-[#18181B] hover:bg-[#F4F4F5] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Key className="w-4 h-4 text-[#52525B]" strokeWidth={1.75} />
                  <span>Gemini API Key</span>
                </span>
                {geminiApiKey && (
                  <span className="w-2 h-2 rounded-full bg-[#0D9488]" />
                )}
              </button>
            )}
          </>
        )}
        rightSlot={
          <>
            <button
              type="button"
              onClick={() => setHistoryModalOpen(true)}
              className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F4F5] text-xs font-medium transition-colors cursor-pointer"
            >
              <History className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>History</span>
              {attemptHistory.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#EEF2FF] text-[10px] font-mono font-semibold text-[#4F46E5]">
                  {attemptHistory.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setCheatSheetOpen(true)}
              className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F4F5] text-xs font-medium transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">RBI Ref</span>
              <span className="sm:hidden">Ref</span>
            </button>

            {IS_DEV && (
              <button
                type="button"
                onClick={() => setApiKeyModalOpen(true)}
                aria-label="Gemini API key settings"
                title={geminiApiKey ? 'Custom Gemini API Key active' : 'Configure custom Gemini API key'}
                className="relative h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F4F5] transition-colors cursor-pointer"
              >
                <Key className="w-3.5 h-3.5" strokeWidth={1.75} />
                {geminiApiKey && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#0D9488]" />
                )}
              </button>
            )}
          </>
        }
      />

      {/* Main Centered Container */}
      <main id="main-content" className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col justify-center">
        <div className="space-y-6">
          {/* Friendly Editorial Hero */}
          <div className="text-center max-w-lg mx-auto space-y-2">
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18181B]">
              Meet your interview board.
            </h1>
            <p className="text-sm text-[#52525B] leading-relaxed">
              Practice live with 4 voice panelists for IBPS &amp; SBI PO. Ready in 5 seconds.
            </p>
          </div>

          {/* 4 Illustrated Panelist Cards */}
          <div className="max-w-3xl mx-auto space-y-2.5 pt-2">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {PANELISTS.map((p) => {
                const isSelected = profile.drillSeat === p.seat;
                const isDimmed = Boolean(profile.drillSeat && !isSelected);
                return (
                  <button
                    key={p.seat}
                    type="button"
                    onClick={() =>
                      setProfile((prev) => ({
                        ...prev,
                        drillSeat: prev.drillSeat === p.seat ? null : p.seat,
                      }))
                    }
                    className={`group relative rounded-2xl p-3 pt-4 border text-center transition-all duration-150 cursor-pointer hover:-translate-y-1 flex flex-col items-center gap-2 ${
                      isDimmed ? 'opacity-45 hover:opacity-85' : ''
                    }`}
                    style={{
                      backgroundColor: p.tileBg,
                      borderColor: isSelected ? p.accentColor : p.tileBorder,
                      boxShadow: isSelected ? `0 0 0 2px ${p.accentColor}33` : undefined,
                    }}
                  >
                    {/* Speech bubble on hover or active */}
                    <div
                      className={`pointer-events-none -mt-6 sm:-mt-7 mb-0.5 px-2 sm:px-2.5 py-0.5 rounded-full bg-[#18181B] text-white text-[10px] sm:text-[11px] font-medium shadow-md max-w-[calc(100%-8px)] truncate sm:max-w-none sm:whitespace-nowrap transition-all duration-150 ${
                        isSelected
                          ? 'opacity-100 translate-y-0'
                          : 'opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0'
                      }`}
                    >
                      {p.greetingQuote}
                    </div>

                    <div
                      className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden shadow-xs border bg-white/60"
                      style={{ borderColor: isSelected ? p.accentColor : p.tileBorder }}
                    >
                      <Image
                        src={p.avatarSrc}
                        alt={`${p.name}, ${p.shortRole}`}
                        width={112}
                        height={112}
                        sizes="96px"
                        priority
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="leading-tight">
                      <div className="font-display font-bold text-sm text-[#18181B]">
                        {p.shortName}
                      </div>
                      <div className="text-[11px] font-semibold" style={{ color: p.accentColor }}>
                        {isSelected
                          ? '1-on-1 Drill'
                          : p.seat === 1 && !session?.user
                            ? `${p.shortRole} · Free`
                            : p.shortRole}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedPanelist && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setProfile((prev) => ({ ...prev, drillSeat: null }))}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[11px] font-medium text-[#52525B] hover:text-[#18181B] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" strokeWidth={1.75} />
                  <span>Reset to full 4-member board</span>
                </button>
              </div>
            )}
          </div>

          {/* Ultra-Low-Friction Quick-Start Pill Bar */}
          <form onSubmit={handleEnterInterview} className="max-w-2xl mx-auto space-y-3">
            <div className="rounded-2xl border border-[#E4E4E7] bg-white p-2.5 sm:p-2 shadow-[0_8px_30px_rgba(24,24,27,0.07)] flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                required
                aria-label="Your name"
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                placeholder="Your name"
                className="w-full sm:flex-1 min-w-0 px-3.5 py-2.5 sm:py-2 text-base sm:text-sm font-medium text-[#18181B] placeholder:text-[#A1A1AA] bg-transparent focus:outline-none rounded-xl hover:bg-[#FAFAFA] focus:bg-[#FAFAFA] transition-colors"
              />

              <div className="grid grid-cols-2 sm:flex items-center p-1 rounded-xl bg-[#F4F4F5] text-xs font-medium shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setProfile((prev) => ({
                      ...prev,
                      targetExam: 'IBPS PO',
                      preferredBank:
                        prev.preferredBank === 'State Bank of India' || !prev.preferredBank
                          ? 'Bank of Baroda'
                          : prev.preferredBank,
                    }))
                  }
                  className={`min-h-10 sm:min-h-0 px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    profile.targetExam === 'IBPS PO'
                      ? 'bg-white text-[#18181B] shadow-2xs font-semibold'
                      : 'text-[#71717A] hover:text-[#18181B]'
                  }`}
                >
                  IBPS PO
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setProfile((prev) => ({
                      ...prev,
                      targetExam: 'SBI PO',
                      preferredBank: 'State Bank of India',
                    }))
                  }
                  className={`min-h-10 sm:min-h-0 px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    profile.targetExam === 'SBI PO'
                      ? 'bg-white text-[#18181B] shadow-2xs font-semibold'
                      : 'text-[#71717A] hover:text-[#18181B]'
                  }`}
                >
                  SBI PO
                </button>
              </div>

              <button
                type="submit"
                disabled={isPreparing}
                className="w-full sm:w-auto min-h-11 sm:min-h-0 justify-center px-5 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-sm font-semibold shadow-[0_2px_0_#000] active:translate-y-0.5 transition cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1.5 disabled:opacity-55"
              >
                {isPreparing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                    <span>Preparing panel...</span>
                  </>
                ) : (
                  <>
                    <span>
                      {selectedPanelist
                        ? `Practice with ${selectedPanelist.shortName}`
                        : 'Start Interview'}
                    </span>
                    <ArrowRight className="w-4 h-4" strokeWidth={2} />
                  </>
                )}
              </button>
            </div>

            {/* Preparation status message */}
            {isPreparing && (
              <p className="text-xs text-[#52525B] text-center animate-pulse">
                {preparationStep}
              </p>
            )}

            {/* Calm Progressive Disclosure Row: Summary Chips + Edit DAF + Board Settings */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
              <div className="flex items-center flex-wrap gap-1.5">
                {!hasDafDetails ? (
                  <button
                    type="button"
                    onClick={() => setShowDafDrawer(true)}
                    className="px-2.5 py-1 rounded-full bg-[#FEFCE8] hover:bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    Complete your DAF
                  </button>
                ) : (
                  [
                    profile.degree.trim(),
                    profile.hometown.trim(),
                    profile.preferredBank || 'Any PSU Bank',
                  ]
                    .filter(Boolean)
                    .map((chip, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-full bg-[#F4F4F5] text-[#3F3F46] text-[11px] font-medium capitalize"
                      >
                        {chip}
                      </span>
                    ))
                )}
                <span className="px-2.5 py-1 rounded-full bg-[#F4F4F5] text-[#3F3F46] text-[11px] font-medium capitalize">
                  {`${profile.sessionMode === 'quick' ? '8m' : '15m'} · ${profile.languagePref}`}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowDafDrawer((prev) => !prev)}
                  className={`min-h-9 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    showDafDrawer
                      ? 'bg-[#EEF2FF] text-[#4F46E5] border border-[#C7D2FE]'
                      : 'bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B]'
                  }`}
                >
                  <FileText className="w-3 h-3" strokeWidth={1.75} />
                  <span>Edit DAF</span>
                  {showDafDrawer ? (
                    <ChevronUp className="w-3 h-3" strokeWidth={1.75} />
                  ) : (
                    <ChevronDown className="w-3 h-3" strokeWidth={1.75} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setShowBoardSettings((prev) => !prev)}
                  className={`min-h-9 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    showBoardSettings
                      ? 'bg-[#EEF2FF] text-[#4F46E5] border border-[#C7D2FE]'
                      : 'bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B]'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" strokeWidth={1.75} />
                  <span>Board settings</span>
                  {showBoardSettings ? (
                    <ChevronUp className="w-3 h-3" strokeWidth={1.75} />
                  ) : (
                    <ChevronDown className="w-3 h-3" strokeWidth={1.75} />
                  )}
                </button>
              </div>
            </div>

            {/* Expandable Edit DAF Drawer (Resume Import + Bio/Grid Forms + Save) */}
            {showDafDrawer && (
              <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 sm:p-5 space-y-4 animate-fade-in">
                {/* Drawer Header: DAF Status + Import Resume + View Mode + Save */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E4E4E7] text-xs">
                  <div className="text-xs">
                    {session?.user && !hasSavedDaf ? (
                      <span className="font-medium text-[#92400E] bg-[#FEFCE8] border border-[#FDE68A] px-2.5 py-1 rounded-lg inline-block">
                        Fill your DAF once — we&apos;ll save it to your account for every interview.
                      </span>
                    ) : (
                      <span className="text-[#52525B] font-medium">
                        Your Detailed Application Form (DAF)
                      </span>
                    )}
                  </div>

                  <div className="flex items-center flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setShowResumeDrawer(!showResumeDrawer)}
                      className="text-[#4F46E5] hover:text-[#4338CA] font-medium flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[#EEF2FF] transition-colors cursor-pointer text-xs"
                    >
                      <Upload className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Import resume</span>
                    </button>

                    <span className="text-[#E4E4E7]">|</span>

                    <button
                      type="button"
                      onClick={() => setViewMode(viewMode === 'bio' ? 'grid' : 'bio')}
                      className="text-[#52525B] hover:text-[#18181B] font-medium flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-white transition-colors cursor-pointer text-xs"
                    >
                      {viewMode === 'bio' ? (
                        <>
                          <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>Edit fields</span>
                        </>
                      ) : (
                        <>
                          <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>Bio view</span>
                        </>
                      )}
                    </button>

                    <span className="text-[#E4E4E7]">|</span>

                    <button
                      type="button"
                      onClick={() => void handleSaveDaf()}
                      disabled={savingDaf}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-xs transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {savingDaf ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Save className="w-3 h-3" strokeWidth={1.75} />
                      )}
                      <span>{savingDaf ? 'Saving...' : 'Save DAF'}</span>
                    </button>

                    {dafSavedNotice && (
                      <span className="text-[11px] font-medium text-[#0D9488] flex items-center gap-1">
                        <Check className="w-3 h-3" strokeWidth={2} />
                        {dafSavedNotice}
                      </span>
                    )}
                  </div>
                </div>

                {/* Collapsible Resume Extraction Box */}
                {showResumeDrawer && (
                  <div className="p-3.5 rounded-xl border border-[#E4E4E7] bg-white space-y-2.5 text-xs animate-fade-in">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#18181B]">Paste resume or bio summary</span>
                      <span className="text-[11px] text-[#71717A]">
                        Autofills degree, hometown &amp; highlights
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      value={resumeText}
                      onChange={(e) => setResumeText(e.target.value)}
                      placeholder="Paste key bullets or bio here (e.g. 'B.Tech CSE 2024 from IET Lucknow, 1 year gap preparing for banking, interested in fintech and chess...')"
                      className="w-full rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] focus:border-[#4F46E5] focus:outline-none p-2.5 text-base sm:text-xs text-[#18181B] placeholder:text-[#A1A1AA] transition-colors font-sans"
                    />
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleAutoFillFromResume}
                        disabled={isParsingResume}
                        className="px-3.5 py-1.5 rounded-lg bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isParsingResume && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
                        )}
                        <span>{isParsingResume ? 'Autofilling...' : 'Autofill from resume'}</span>
                      </button>

                      {resumeParseSuccess && (
                        <span className="text-xs text-[#0D9488] font-medium flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" strokeWidth={2} />
                          Profile updated
                        </span>
                      )}
                      {resumeError && (
                        <span className="text-xs text-[#E11D48] flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
                          {resumeError}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {viewMode === 'bio' ? (
                  <div className="text-[15px] sm:text-[16px] leading-[2.1] text-[#52525B] font-normal p-4 rounded-xl bg-white border border-[#E4E4E7]">
                    <span>I&apos;m </span>
                    <span className="inline-block border-b-2 border-[#C7D2FE] bg-[#EEF2FF]/70 hover:bg-[#EEF2FF] focus-within:border-[#4F46E5] rounded-t px-1.5 py-0.5 mx-0.5 transition align-baseline">
                      <input
                        type="text"
                        required
                        aria-label="Candidate full name"
                        value={profile.name}
                        onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                        placeholder="Candidate name"
                        size={Math.max(profile.name.length || 14, 4)}
                        className="daf-inline-field bg-transparent text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none text-base sm:text-[15px] font-semibold"
                      />
                    </span>
                    <span>, targeting </span>
                    <span className="inline-block border-b-2 border-[#C7D2FE] bg-[#EEF2FF]/70 hover:bg-[#EEF2FF] focus-within:border-[#4F46E5] rounded-t px-1.5 py-0.5 mx-0.5 transition align-baseline">
                      <select
                        aria-label="Target exam"
                        value={profile.targetExam}
                        onChange={(e) => {
                          const exam = e.target.value as 'IBPS PO' | 'SBI PO';
                          setProfile((prev) => ({
                            ...prev,
                            targetExam: exam,
                            preferredBank:
                              exam === 'SBI PO'
                                ? 'State Bank of India'
                                : prev.preferredBank || 'Bank of Baroda',
                          }));
                        }}
                        className="daf-inline-field bg-transparent text-[#18181B] font-semibold focus:outline-none cursor-pointer pr-1 text-base sm:text-[15px]"
                      >
                        <option value="IBPS PO">IBPS PO</option>
                        <option value="SBI PO">SBI PO</option>
                      </select>
                    </span>
                    <span> (top preference: </span>
                    <span className="inline-block border-b-2 border-[#C7D2FE] bg-[#EEF2FF]/70 hover:bg-[#EEF2FF] focus-within:border-[#4F46E5] rounded-t px-1.5 py-0.5 mx-0.5 transition align-baseline">
                      <select
                        aria-label="Preferred bank"
                        value={profile.preferredBank || ''}
                        onChange={(e) => setProfile({ ...profile, preferredBank: e.target.value })}
                        className="daf-inline-field bg-transparent text-[#18181B] font-semibold focus:outline-none cursor-pointer pr-1 text-base sm:text-[15px]"
                      >
                        <option value="">Any PSU Bank</option>
                        {PSU_BANK_OPTIONS.map((bank) => (
                          <option key={bank} value={bank}>
                            {bank}
                          </option>
                        ))}
                      </select>
                    </span>
                    <span>). Graduated in </span>
                    <span className="inline-block border-b-2 border-[#C7D2FE] bg-[#EEF2FF]/70 hover:bg-[#EEF2FF] focus-within:border-[#4F46E5] rounded-t px-1.5 py-0.5 mx-0.5 transition align-baseline">
                      <input
                        type="text"
                        aria-label="Graduation year"
                        value={profile.graduationYear}
                        onChange={(e) => setProfile({ ...profile, graduationYear: e.target.value })}
                        placeholder="2024"
                        size={Math.max(profile.graduationYear.length || 4, 4)}
                        className="daf-inline-field bg-transparent text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none text-base sm:text-[15px] font-semibold font-mono"
                      />
                    </span>
                    <span> with a </span>
                    <span className="inline-block border-b-2 border-[#C7D2FE] bg-[#EEF2FF]/70 hover:bg-[#EEF2FF] focus-within:border-[#4F46E5] rounded-t px-1.5 py-0.5 mx-0.5 transition align-baseline">
                      <input
                        type="text"
                        required
                        aria-label="Degree"
                        value={profile.degree}
                        onChange={(e) => setProfile({ ...profile, degree: e.target.value })}
                        placeholder="B.Tech"
                        size={Math.max(profile.degree.length || 6, 4)}
                        className="daf-inline-field bg-transparent text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none text-base sm:text-[15px] font-semibold"
                      />
                    </span>
                    <span> in </span>
                    <span className="inline-block border-b-2 border-[#C7D2FE] bg-[#EEF2FF]/70 hover:bg-[#EEF2FF] focus-within:border-[#4F46E5] rounded-t px-1.5 py-0.5 mx-0.5 transition align-baseline">
                      <input
                        type="text"
                        required
                        aria-label="Academic stream or major"
                        value={profile.stream}
                        onChange={(e) => setProfile({ ...profile, stream: e.target.value })}
                        placeholder="Computer Science & Engineering"
                        size={Math.min(32, Math.max(profile.stream.length || 18, 8))}
                        className="daf-inline-field bg-transparent text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none text-base sm:text-[15px] font-semibold"
                      />
                    </span>
                    <span> from </span>
                    <span className="inline-block border-b-2 border-[#C7D2FE] bg-[#EEF2FF]/70 hover:bg-[#EEF2FF] focus-within:border-[#4F46E5] rounded-t px-1.5 py-0.5 mx-0.5 transition align-baseline">
                      <input
                        type="text"
                        required
                        aria-label="Hometown"
                        value={profile.hometown}
                        onChange={(e) => setProfile({ ...profile, hometown: e.target.value })}
                        placeholder="Lucknow"
                        size={Math.max(profile.hometown.length || 6, 4)}
                        className="daf-inline-field bg-transparent text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none text-base sm:text-[15px] font-semibold"
                      />
                    </span>
                    <span>, </span>
                    <span className="inline-block border-b-2 border-[#C7D2FE] bg-[#EEF2FF]/70 hover:bg-[#EEF2FF] focus-within:border-[#4F46E5] rounded-t px-1.5 py-0.5 mx-0.5 transition align-baseline">
                      <input
                        type="text"
                        required
                        aria-label="State"
                        value={profile.state}
                        onChange={(e) => setProfile({ ...profile, state: e.target.value })}
                        placeholder="Uttar Pradesh"
                        size={Math.max(profile.state.length || 9, 4)}
                        className="daf-inline-field bg-transparent text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none text-base sm:text-[15px] font-semibold"
                      />
                    </span>
                    <span>. Currently </span>
                    <span className="inline-block border-b-2 border-[#C7D2FE] bg-[#EEF2FF]/70 hover:bg-[#EEF2FF] focus-within:border-[#4F46E5] rounded-t px-1.5 py-0.5 mx-0.5 transition align-baseline">
                      <select
                        aria-label="Current career status"
                        value={profile.careerStatus}
                        onChange={(e) =>
                          setProfile({
                            ...profile,
                            careerStatus: e.target.value as 'fresher' | 'gap' | 'working',
                          })
                        }
                        className="daf-inline-field bg-transparent text-[#18181B] font-semibold focus:outline-none cursor-pointer pr-1 text-base sm:text-[15px]"
                      >
                        <option value="fresher">a fresher</option>
                        <option value="gap">on a gap year</option>
                        <option value="working">working</option>
                      </select>
                    </span>
                    <span> (</span>
                    <span className="inline-block border-b-2 border-[#C7D2FE] bg-[#EEF2FF]/70 hover:bg-[#EEF2FF] focus-within:border-[#4F46E5] rounded-t px-1.5 py-0.5 mx-0.5 transition align-baseline">
                      <input
                        type="text"
                        aria-label="Work or gap year details"
                        value={profile.gapOrWorkDetails}
                        onChange={(e) =>
                          setProfile({ ...profile, gapOrWorkDetails: e.target.value })
                        }
                        placeholder="e.g. 1-year exam preparation"
                        size={Math.min(38, Math.max(profile.gapOrWorkDetails.length || 18, 8))}
                        className="daf-inline-field bg-transparent text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none text-base sm:text-[15px] font-semibold"
                      />
                    </span>
                    <span>), and outside work I enjoy </span>
                    <span className="inline-block border-b-2 border-[#C7D2FE] bg-[#EEF2FF]/70 hover:bg-[#EEF2FF] focus-within:border-[#4F46E5] rounded-t px-1.5 py-0.5 mx-0.5 transition align-baseline">
                      <input
                        type="text"
                        aria-label="Hobbies and interests"
                        value={profile.hobbies}
                        onChange={(e) => setProfile({ ...profile, hobbies: e.target.value })}
                        placeholder="e.g. Chess, reading, fintech"
                        size={Math.min(36, Math.max(profile.hobbies.length || 18, 8))}
                        className="daf-inline-field bg-transparent text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none text-base sm:text-[15px] font-semibold"
                      />
                    </span>
                    <span>.</span>
                  </div>
                ) : (
                  <div className="space-y-3 animate-fade-in">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-[#52525B]">Preferred Bank</label>
                        <select
                          value={profile.preferredBank || ''}
                          onChange={(e) => setProfile({ ...profile, preferredBank: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] focus:border-[#4F46E5] focus:outline-none text-base sm:text-xs text-[#18181B]"
                        >
                          <option value="">Any Public Sector Bank</option>
                          {PSU_BANK_OPTIONS.map((bank) => (
                            <option key={bank} value={bank}>
                              {bank}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-medium text-[#52525B]">Experience Status</label>
                        <div className="grid grid-cols-3 gap-1 p-1 bg-white border border-[#E4E4E7] rounded-xl h-10 sm:h-[34px] items-center">
                          {(
                            [
                              { id: 'fresher', label: 'Fresher' },
                              { id: 'gap', label: 'Gap year' },
                              { id: 'working', label: 'Working' },
                            ] as const
                          ).map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setProfile({ ...profile, careerStatus: item.id })}
                              className={`h-full text-[11px] rounded-lg transition-colors cursor-pointer ${
                                profile.careerStatus === item.id
                                  ? 'bg-[#EEF2FF] text-[#4F46E5] font-semibold'
                                  : 'text-[#52525B] hover:text-[#18181B]'
                              }`}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-[#52525B]">Degree</label>
                        <input
                          type="text"
                          required
                          value={profile.degree}
                          onChange={(e) => setProfile({ ...profile, degree: e.target.value })}
                          placeholder="B.Tech"
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] focus:border-[#4F46E5] focus:outline-none text-base sm:text-xs text-[#18181B]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-medium text-[#52525B]">Stream / Major</label>
                        <input
                          type="text"
                          required
                          value={profile.stream}
                          onChange={(e) => setProfile({ ...profile, stream: e.target.value })}
                          placeholder="CSE"
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] focus:border-[#4F46E5] focus:outline-none text-base sm:text-xs text-[#18181B]"
                        />
                      </div>

                      <div className="space-y-1 col-span-2 sm:col-span-1">
                        <label className="text-xs font-medium text-[#52525B]">Year</label>
                        <input
                          type="text"
                          value={profile.graduationYear}
                          onChange={(e) => setProfile({ ...profile, graduationYear: e.target.value })}
                          placeholder="2024"
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] focus:border-[#4F46E5] focus:outline-none text-base sm:text-xs text-[#18181B] font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-[#52525B]">Hometown</label>
                        <input
                          type="text"
                          required
                          value={profile.hometown}
                          onChange={(e) => setProfile({ ...profile, hometown: e.target.value })}
                          placeholder="Lucknow"
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] focus:border-[#4F46E5] focus:outline-none text-base sm:text-xs text-[#18181B]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-medium text-[#52525B]">State</label>
                        <input
                          type="text"
                          required
                          value={profile.state}
                          onChange={(e) => setProfile({ ...profile, state: e.target.value })}
                          placeholder="Uttar Pradesh"
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] focus:border-[#4F46E5] focus:outline-none text-base sm:text-xs text-[#18181B]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-[#52525B]">Work or gap details</label>
                        <input
                          type="text"
                          value={profile.gapOrWorkDetails}
                          onChange={(e) =>
                            setProfile({ ...profile, gapOrWorkDetails: e.target.value })
                          }
                          placeholder="1-year preparation gap"
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] focus:border-[#4F46E5] focus:outline-none text-base sm:text-xs text-[#18181B]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-medium text-[#52525B]">Hobbies &amp; interests</label>
                        <input
                          type="text"
                          value={profile.hobbies}
                          onChange={(e) => setProfile({ ...profile, hobbies: e.target.value })}
                          placeholder="Chess, fintech trends"
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] focus:border-[#4F46E5] focus:outline-none text-base sm:text-xs text-[#18181B]"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Expandable Board Settings Drawer */}
            {showBoardSettings && (
              <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs animate-fade-in">
                {/* Language */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-[#52525B] block">Language</span>
                  <div className="flex items-center p-1 bg-white border border-[#E4E4E7] rounded-xl">
                    {(['english', 'hinglish', 'hindi'] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setProfile({ ...profile, languagePref: lang })}
                        className={`flex-1 min-h-9 sm:min-h-0 px-2 py-1.5 sm:py-1 rounded-lg capitalize transition-colors cursor-pointer ${
                          profile.languagePref === lang
                            ? 'bg-[#18181B] text-white font-semibold'
                            : 'text-[#52525B] hover:text-[#18181B]'
                        }`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Duration */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-[#52525B] block">Session Length</span>
                  <div className="flex items-center p-1 bg-white border border-[#E4E4E7] rounded-xl font-mono">
                    <button
                      type="button"
                      onClick={() => setProfile({ ...profile, sessionMode: 'quick' })}
                      className={`flex-1 min-h-9 sm:min-h-0 px-2 py-1.5 sm:py-1 rounded-lg transition-colors cursor-pointer ${
                        profile.sessionMode === 'quick'
                          ? 'bg-[#18181B] text-white font-semibold'
                          : 'text-[#52525B] hover:text-[#18181B]'
                      }`}
                    >
                      8 min
                    </button>
                    <button
                      type="button"
                      onClick={() => setProfile({ ...profile, sessionMode: 'full' })}
                      className={`flex-1 min-h-9 sm:min-h-0 px-2 py-1.5 sm:py-1 rounded-lg transition-colors cursor-pointer ${
                        profile.sessionMode === 'full'
                          ? 'bg-[#18181B] text-white font-semibold'
                          : 'text-[#52525B] hover:text-[#18181B]'
                      }`}
                    >
                      15 min
                    </button>
                  </div>
                </div>

                {/* Board Temperament */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-[#52525B] block">Temperament</span>
                  <div className="flex items-center p-1 bg-white border border-[#E4E4E7] rounded-xl">
                    <button
                      type="button"
                      onClick={() => setProfile({ ...profile, boardTemperament: 'standard' })}
                      className={`flex-1 min-h-9 sm:min-h-0 px-2 py-1.5 sm:py-1 rounded-lg transition-colors cursor-pointer ${
                        (profile.boardTemperament || 'standard') === 'standard'
                          ? 'bg-[#18181B] text-white font-semibold'
                          : 'text-[#52525B] hover:text-[#18181B]'
                      }`}
                    >
                      Standard
                    </button>
                    <button
                      type="button"
                      onClick={() => setProfile({ ...profile, boardTemperament: 'stress' })}
                      className={`flex-1 min-h-9 sm:min-h-0 px-2 py-1.5 sm:py-1 rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                        profile.boardTemperament === 'stress'
                          ? 'bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA] font-semibold'
                          : 'text-[#52525B] hover:text-[#18181B]'
                      }`}
                    >
                      <Flame className="w-3 h-3" strokeWidth={1.75} />
                      <span>Stress Panel</span>
                    </button>
                  </div>
                </div>

                {/* Live Current Affairs */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-[#52525B] block">Current Affairs</span>
                  <button
                    type="button"
                    onClick={() =>
                      setProfile((prev) => ({
                        ...prev,
                        includeCurrentAffairs: prev.includeCurrentAffairs === false,
                      }))
                    }
                    className={`w-full min-h-10 sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-xl border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                      profile.includeCurrentAffairs !== false
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46] font-semibold'
                        : 'bg-white border-[#E4E4E7] text-[#52525B] hover:text-[#18181B]'
                    }`}
                    title="Include Search-grounded recent RBI, banking & economic current affairs"
                  >
                    <Newspaper className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Live News: {profile.includeCurrentAffairs !== false ? 'On' : 'Off'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Error Banner */}
            {errorMessage && (
              <div className="p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#9F1239] flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#E11D48] shrink-0" strokeWidth={1.75} />
                  <span>{errorMessage}</span>
                </div>
                {(errorCode === 'INSUFFICIENT_CREDITS' ||
                  errorCode === 'PAID_SEAT_REQUIRED' ||
                  errorCode === 'FREE_TRIAL_USED') && (
                  <div className="flex items-center flex-wrap gap-2 shrink-0">
                    {errorCode !== 'FREE_TRIAL_USED' && profile.drillSeat !== 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfile((prev) => ({
                            ...prev,
                            drillSeat: 1,
                            isFreeTrial: !session?.user,
                          }));
                          setErrorMessage(null);
                          setErrorCode(null);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white border border-[#FECDD3] font-semibold text-[#9F1239] hover:bg-[#FFE4E6] transition cursor-pointer"
                      >
                        Try 1-Panelist Free Mock
                      </button>
                    )}
                    {!session?.user && (
                      <Link
                        href="/auth/sign-in?redirectTo=/"
                        className="px-2.5 py-1 rounded-lg bg-white border border-[#C7D2FE] font-semibold text-[#4F46E5] hover:bg-[#EEF2FF] transition"
                      >
                        Sign in
                      </Link>
                    )}
                    <Link
                      href="/pricing"
                      className="font-semibold underline underline-offset-2 text-[#9F1239] hover:text-[#881337]"
                    >
                      View Pricing &rarr;
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* Adaptive Weakness Focus Bar */}
            {weaknessProfile.summaryLines.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#FEFCE8] border border-[#FDE68A] text-xs text-[#92400E]">
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  <Target className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" strokeWidth={1.75} />
                  <span className="text-[11px] leading-relaxed">
                    <strong className="text-[#78350F] font-semibold">Adaptive Focus:</strong>{' '}
                    {weaknessProfile.summaryLines[0]}
                  </span>
                </div>
                {weaknessProfile.recommendedDrillSeat && (
                  <button
                    type="button"
                    onClick={() =>
                      setProfile((prev) => ({
                        ...prev,
                        drillSeat: weaknessProfile.recommendedDrillSeat,
                      }))
                    }
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                  >
                    Drill Seat {weaknessProfile.recommendedDrillSeat}
                  </button>
                )}
              </div>
            )}

            {/* Smart Round Memory & Past-Question Exclusion Status Bar */}
            {questionHistory.pastQuestions.length > 0 && (
              <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] text-xs text-[#52525B]">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5]" />
                  <span>
                    <strong className="text-[#18181B] font-semibold">
                      Round #{questionHistory.roundCount}
                    </strong>{' '}
                    · {questionHistory.pastQuestions.length} past questions avoided
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleResetMemory}
                  className="text-[11px] text-[#52525B] hover:text-[#18181B] underline underline-offset-2 transition-colors cursor-pointer"
                >
                  Reset memory
                </button>
              </div>
            )}

            {/* Practice Acknowledgment (persisted in localStorage) */}
            {!acceptedDisclaimer ? (
              <div
                className={`rounded-xl border p-3 transition-colors ${
                  disclaimerHighlight
                    ? 'border-[#FDE68A] bg-[#FEFCE8]'
                    : 'border-[#E4E4E7] bg-[#FAFAFA]'
                }`}
              >
                <label
                  htmlFor="ai-disclaimer-checkbox"
                  className="flex items-start gap-2.5 cursor-pointer text-[11px] sm:text-xs text-[#52525B] leading-relaxed"
                >
                  <input
                    id="ai-disclaimer-checkbox"
                    type="checkbox"
                    checked={acceptedDisclaimer}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setAcceptedDisclaimer(checked);
                      if (checked) {
                        setDisclaimerHighlight(false);
                        localStorage.setItem('ibps_ai_disclaimer_accepted', 'true');
                        sessionStorage.setItem('ibps_ai_disclaimer_accepted', 'true');
                      } else {
                        localStorage.removeItem('ibps_ai_disclaimer_accepted');
                        sessionStorage.removeItem('ibps_ai_disclaimer_accepted');
                      }
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-[#D4D4D8] bg-white accent-[#4F46E5] shrink-0 cursor-pointer"
                  />
                  <span>
                    I understand <strong className="text-[#18181B]">Merit</strong> is an independent AI
                    practice platform (not affiliated with IBPS, SBI, or RBI) and will verify figures
                    with official sources.{' '}
                    <Link href="/terms" className="text-[#4F46E5] hover:underline font-medium">
                      Terms
                    </Link>{' '}
                    ·{' '}
                    <Link href="/privacy" className="text-[#4F46E5] hover:underline font-medium">
                      Privacy
                    </Link>
                  </span>
                </label>
                {disclaimerHighlight && (
                  <p className="mt-1.5 pl-6 text-[11px] text-[#B45309] flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                    <span>Please tick the acknowledgment above before starting.</span>
                  </p>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-[#71717A] text-center">
                Independent AI practice simulation ·{' '}
                <Link href="/terms" className="hover:text-[#18181B] underline underline-offset-2">
                  Terms
                </Link>{' '}
                ·{' '}
                <Link href="/privacy" className="hover:text-[#18181B] underline underline-offset-2">
                  Privacy
                </Link>
              </p>
            )}
          </form>

          {/* Concise below-the-fold overview for search & first-time visitors */}
          <section
            aria-label="How Merit works"
            className="max-w-3xl mx-auto pt-8 mt-4 border-t border-[#F4F4F5] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs"
          >
            <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 space-y-1">
              <h2 className="font-display font-bold text-sm text-[#18181B]">
                4-Member Bank Board
              </h2>
              <p className="text-[#52525B] leading-relaxed">
                Practice live voice viva with a Chairman, RBI Nominee, Economist, and CGM HR in
                Indian English, Hinglish, or Hindi.
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 space-y-1">
              <h2 className="font-display font-bold text-sm text-[#18181B]">
                DAF &amp; RBI Policy Drills
              </h2>
              <p className="text-[#52525B] leading-relaxed">
                Questions adapt to your graduation degree, hometown, work gap, and current RBI
                norms with anti-bluff scoring.
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 space-y-1.5">
              <h2 className="font-display font-bold text-sm text-[#18181B]">
                100-Mark Scorecard
              </h2>
              <p className="text-[#52525B] leading-relaxed">
                Get question-by-question critiques, ideal answers, and a final merit estimate
                (IBPS 80:20, SBI 75:25).
              </p>
              <div className="flex items-center gap-3 pt-0.5 font-medium">
                <Link href="/calculator" className="text-[#4F46E5] hover:underline">
                  Merit calculator &rarr;
                </Link>
                <Link href="/pricing" className="text-[#18181B] hover:text-[#4F46E5] hover:underline">
                  Pricing &rarr;
                </Link>
              </div>
            </div>
          </section>

          {pricingSection}
        </div>
      </main>

      <SiteFooter />

      {/* API Key Modal (Dev Only) */}
      {IS_DEV && apiKeyModalOpen && (
        <div
          onClick={() => setApiKeyModalOpen(false)}
          className="fixed inset-0 z-50 bg-[#18181B]/40 sm:backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-2xl sm:rounded-2xl border border-[#E4E4E7] bg-white text-[#18181B] p-4 sm:p-6 pb-safe sm:pb-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#18181B] text-sm font-display font-bold">
                <Key className="w-4 h-4 text-[#4F46E5]" strokeWidth={1.75} />
                <span>Gemini API Key</span>
              </div>
              <button
                type="button"
                onClick={() => setApiKeyModalOpen(false)}
                aria-label="Close API key modal"
                className="min-w-10 min-h-10 flex items-center justify-center rounded-xl hover:bg-[#F4F4F5] text-[#71717A] hover:text-[#18181B] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            <p className="text-xs text-[#52525B] leading-relaxed font-sans">
              Enter your Gemini API key below. If omitted, the server environment key will be used.
              Saved only inside your local browser storage.
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#18181B]">Key String</label>
              <input
                type="password"
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full px-3 py-2.5 sm:py-2 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] text-base sm:text-xs text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#4F46E5] font-mono"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApiKeyModalOpen(false)}
                className="min-h-10 sm:min-h-0 px-3 py-1.5 rounded-lg text-xs text-[#52525B] hover:text-[#18181B] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveApiKey}
                className="min-h-10 sm:min-h-0 px-4 py-1.5 rounded-xl bg-[#18181B] text-white hover:bg-[#27272A] font-semibold text-xs transition-colors cursor-pointer"
              >
                Save Key
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Key Saved Toast (Dev Only) */}
      {IS_DEV && keySavedToast && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl bg-[#18181B] text-white text-xs shadow-xl flex items-center gap-2">
          <Check className="w-4 h-4 text-[#34D399]" strokeWidth={2} />
          <span>API Key saved locally.</span>
        </div>
      )}

      {/* Attempt History Modal */}
      {historyModalOpen && (
        <div
          onClick={() => setHistoryModalOpen(false)}
          className="fixed inset-0 z-50 bg-[#18181B]/40 sm:backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88dvh] sm:max-h-[85vh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[#E4E4E7] bg-white text-[#18181B] p-4 sm:p-6 pb-safe sm:pb-6 space-y-4 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 text-[#18181B] text-sm font-display font-bold">
                <History className="w-4 h-4 text-[#4F46E5]" strokeWidth={1.75} />
                <span>Saved Practice Attempts ({attemptHistory.length})</span>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalOpen(false)}
                aria-label="Close history modal"
                className="min-w-10 min-h-10 flex items-center justify-center rounded-xl hover:bg-[#F4F4F5] text-[#71717A] hover:text-[#18181B] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            {attemptHistory.length === 0 ? (
              <div className="py-12 text-center space-y-2 text-xs text-[#52525B]">
                <p className="text-[#18181B] font-semibold">No completed attempts saved yet.</p>
                <p className="text-[#71717A]">
                  Finish an interview or focused seat drill to track your score trajectory and review
                  model answers anytime.
                </p>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto pr-1 space-y-2.5">
                {attemptHistory.map((attempt, idx) => {
                  const prev = attemptHistory[idx + 1];
                  const delta = prev ? attempt.overallScore - prev.overallScore : null;
                  return (
                    <div
                      key={attempt.id}
                      className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#18181B]">
                            {attempt.candidateName}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-white border border-[#E4E4E7] text-[10px] font-mono text-[#18181B]">
                            {attempt.targetExam}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-white border border-[#E4E4E7] text-[10px] font-mono text-[#52525B]">
                            {attempt.drillSeat ? `Seat ${attempt.drillSeat} Drill` : 'Full Board'}
                          </span>
                          {attempt.boardTemperament === 'stress' && (
                            <span className="px-2 py-0.5 rounded-md bg-[#FFF7ED] border border-[#FED7AA] text-[10px] font-mono text-[#C2410C]">
                              Stress
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#71717A] font-mono">
                          {new Date(attempt.timestamp).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          · {attempt.verdict}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="flex items-baseline justify-end gap-1.5">
                            <span className="text-lg font-mono font-bold text-[#18181B] tabular-nums">
                              {attempt.overallScore}
                            </span>
                            <span className="text-[11px] text-[#71717A] font-mono">/100</span>
                            {delta !== null && delta !== 0 && (
                              <span
                                className={`text-[11px] font-mono font-semibold ${
                                  delta > 0 ? 'text-[#0D9488]' : 'text-[#E11D48]'
                                }`}
                              >
                                {delta > 0 ? `+${delta}` : delta}
                              </span>
                            )}
                          </div>
                        </div>

                        {attempt.report?.categoryScores && (
                          <button
                            type="button"
                            onClick={() => handleOpenPastAttempt(attempt)}
                            className="px-3 py-1.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-xs transition-colors cursor-pointer"
                          >
                            Open Report
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-2 border-t border-[#E4E4E7] flex items-center justify-between shrink-0">
              {localAttempts.length > 0 ? (
                <button
                  type="button"
                  onClick={handleClearAttemptHistory}
                  className="px-3 py-1.5 rounded-lg bg-[#FAFAFA] hover:bg-[#FFF1F2] border border-[#E4E4E7] hover:border-[#FECDD3] text-[#52525B] hover:text-[#E11D48] text-xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Clear History</span>
                </button>
              ) : (
                <div />
              )}
              <button
                type="button"
                onClick={() => setHistoryModalOpen(false)}
                className="px-4 py-1.5 rounded-xl bg-[#F4F4F5] hover:bg-[#E4E4E7] text-xs font-semibold text-[#18181B] transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RBI Reference Modal */}
      {cheatSheetOpen && (
        <div
          onClick={() => setCheatSheetOpen(false)}
          className="fixed inset-0 z-50 bg-[#18181B]/40 sm:backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88dvh] sm:max-h-[85vh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[#E4E4E7] bg-white text-[#18181B] p-4 sm:p-6 pb-safe sm:pb-6 space-y-4 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 text-[#18181B] text-sm font-display font-bold">
                <BookOpen className="w-4 h-4 text-[#4F46E5]" strokeWidth={1.75} />
                <span>RBI &amp; Banking Standards (2026 Reference)</span>
              </div>
              <button
                type="button"
                onClick={() => setCheatSheetOpen(false)}
                aria-label="Close RBI reference"
                className="min-w-10 min-h-10 flex items-center justify-center rounded-xl hover:bg-[#F4F4F5] text-[#71717A] hover:text-[#18181B] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pr-2 space-y-3 text-xs text-[#3F3F46] leading-relaxed font-sans">
              <div className="p-3 rounded-xl bg-[#FEFCE8] border border-[#FDE68A] text-[#92400E] text-[11px] flex items-start gap-2">
                <ShieldAlert className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" strokeWidth={1.75} />
                <span>
                  Static practice benchmark only — RBI MPC rates change periodically. Always verify
                  latest figures on rbi.org.in.
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-1">
                <span className="text-xs font-semibold text-[#18181B] block">
                  Monetary Policy Rates (Dec 2026 MPC · LAF Corridor)
                </span>
                <p className="font-mono text-[#52525B] text-[11px] tabular-nums">
                  Repo: 6.00% · SDF: 5.75% · MSF: 6.25% · Bank Rate: 6.25% · CRR: 3.00% · SLR: 18.00% · Stance: Calibrated tightening
                </p>
                <p className="text-[11px] text-[#52525B]">
                  64th MPC (2–4 Dec 2026): 50 bps hike from 5.50% to 6.00% (5–1 vote, one member preferring 25 bps).
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-1">
                <span className="text-xs font-semibold text-[#18181B] block">
                  Priority Sector Lending (PSL Norms)
                </span>
                <p className="text-[#52525B] text-xs">
                  Overall Target: 40% of ANBC. Agriculture: 18% (Small &amp; Marginal Farmers 10%),
                  Micro Enterprises: 7.5%, Weaker Sections: 12%. Deficit diverted to RIDF/NABARD.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-1">
                <span className="text-xs font-semibold text-[#18181B] block">
                  NPA Norms &amp; Asset Classification
                </span>
                <p className="text-[#52525B] text-xs">
                  Term loan overdue &gt; 90 days = NPA. SMA-0 (1–30d), SMA-1 (31–60d), SMA-2 (61–90d).
                  Substandard (15% prov), Doubtful D1 (25%), D2 (40%), D3 (100%), Loss (100%).
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-1">
                <span className="text-xs font-semibold text-[#18181B] block">
                  Stressed Asset Recovery &amp; DICGC
                </span>
                <p className="text-[#52525B] text-xs">
                  SARFAESI Act 2002 (collateral enforcement without court &gt; ₹1L), IBC 2016 (NCLT
                  180+90d), DRT (&ge; ₹20L), Lok Adalats (&le; ₹20L). DICGC covers up to ₹5,00,000
                  per depositor.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-1">
                <span className="text-xs font-semibold text-[#18181B] block">
                  Flagship Financial Inclusion Schemes
                </span>
                <p className="text-[#52525B] text-xs">
                  PMJDY (zero balance, RuPay, ₹10,000 OD), PMMY Mudra (Shishu up to ₹50k, Kishore
                  ₹50k–₹5L, Tarun ₹5L–₹10L/₹20L), PM Vishwakarma (18 trades, ₹15k kit, ₹1L+₹2L @
                  5%).
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-[#E4E4E7] flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setCheatSheetOpen(false)}
                className="px-4 py-1.5 rounded-xl bg-[#F4F4F5] hover:bg-[#E4E4E7] text-xs font-semibold text-[#18181B] transition-colors cursor-pointer"
              >
                Close Reference
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
