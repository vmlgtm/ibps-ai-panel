'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CandidateProfile,
  PanelistVoiceMap,
  PanelSeatId,
  PreInterviewDossier,
  ResolvedPanelistVoice,
  TranscriptEntry,
} from '@/lib/types';
import {
  PANELISTS,
  PANELISTS_BY_SEAT,
  getQuestionQuotaForProfile,
} from '@/lib/panelists';
import {
  DEFAULT_LIVE_RBI_RATES,
  SAMPLE_PROFILES,
  RBI_FACTSHEET_SUMMARY,
} from '@/lib/rbi-factsheet';
import {
  LiveSessionStatus,
  PanelBoardLiveController,
} from '@/lib/gemini-live-client';
import { isUiSoundMuted, setUiSoundMuted } from '@/lib/ui-sound';
import { PanelistCard } from '@/components/PanelistCard';
import { WebcamMirror } from '@/components/WebcamMirror';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Subtitles,
  Hand,
  SkipForward,
  PhoneOff,
  Play,
  MessageSquare,
  FileText,
  X,
  Send,
  AlertCircle,
  Layout,
  LayoutGrid,
  Check,
  Flame,
  Eye,
  EyeOff,
  Volume2,
  VolumeX,
} from 'lucide-react';

const GREENROOM_TIPS = [
  'If you do not know a figure, admit it calmly — the board rewards honesty over guessing.',
  'Aim for 40–60 second structured answers: state your core point first, then one concrete example.',
  'Keep your posture upright and speak clearly toward your mic; press Space when you finish an answer.',
  'Expect Seat 4 (CGM HR) to test grassroots empathy and conversational Hindi/Hinglish readiness.',
];

const DEFAULT_DOSSIER: PreInterviewDossier = {
  hometownFacts: [
    'Major commercial and agricultural trading center in the region',
    'High density of Regional Rural Bank (RRB) and Lead Bank offices',
    'Known for traditional handicraft artisans eligible for PM Vishwakarma scheme',
  ],
  degreeCrossQuestions: [
    'How does your educational background help modernize banking operations?',
    'With core banking and digital payments scaling, how will you bridge customer security with service?',
  ],
  currentBankingTopics: [
    'RBI 2026 Monetary Policy: Repo rate at 6.50% & SDF 6.25%',
    'Priority Sector Lending (PSL) sub-targets for small & marginal farmers',
    'Asset quality management: SMA-0/1/2 triggers and SARFAESI 2002 recovery',
  ],
  rbiQuickRef: RBI_FACTSHEET_SUMMARY,
};

const DEMO_RESPONSES: Record<PanelSeatId, string> = {
  1: 'Thank you, respected Chairman Sir. Having completed my graduation, I am eager to join public sector banking because it combines nationwide career leadership with direct grassroots financial inclusion. My academic training in structured problem solving makes me well suited for probationary officer responsibilities.',
  2: 'Sir, the Reserve Bank of India currently maintains the Policy Repo Rate at 6.50%, the Standing Deposit Facility (SDF) at 6.25%, and the Cash Reserve Ratio at 4.50%. When the repo rate is adjusted, it transmits through bank MCLR and EBLR benchmarks, balancing growth with inflation moderation. Regarding NPAs, accounts overdue past 90 days enter sub-standard categorization.',
  3: 'Respected Professor, my academic degree gives me deep appreciation for quantitative modeling and operational efficiency. In banking, these principles directly apply to core reconciliation, risk scoring, and credit appraisal. Furthermore, rural capex investments have a 2.5x multiplier on priority sector credit off-take.',
  4: 'Sir, agar branch mein koi kisan bhai ya senior citizen pareshaan aate hain, pehle main unhe aadar se baithaunga aur unki baat dhyan se sununga. KCC subsidy ya DBT issue ko priority par resolve karna aur regional bhasha mein connect karna hi ek sacche bank officer ka kartavya hai.',
};

export default function BoardroomPage() {
  const router = useRouter();

  // Profile & Dossier State
  const [profile, setProfile] = useState<CandidateProfile>(SAMPLE_PROFILES[0]);
  const [dossier, setDossier] = useState<PreInterviewDossier>(DEFAULT_DOSSIER);

  // Live Interview Board State
  const [controller, setController] = useState<PanelBoardLiveController | null>(null);
  const controllerRef = useRef<PanelBoardLiveController | null>(null);
  const [status, setStatus] = useState<LiveSessionStatus>('idle');
  const [activeSeat, setActiveSeat] = useState<PanelSeatId>(1);
  const [activeSessionInfo, setActiveSessionInfo] = useState<{
    model: string;
    seat: PanelSeatId;
    voice: ResolvedPanelistVoice;
  } | null>(null);
  const [panelistSpeaking, setPanelistSpeaking] = useState<boolean>(false);
  const panelistSpeakingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [panelistAudioLevel, setPanelistAudioLevel] = useState<number>(0);
  const [candidateAudioLevel, setCandidateAudioLevel] = useState<number>(0);
  const [isMicMuted, setIsMicMuted] = useState<boolean>(false);
  const [isCameraOn, setIsCameraOn] = useState<boolean>(true);
  const [showCaptions, setShowCaptions] = useState<boolean>(true);
  const [layoutMode, setLayoutMode] = useState<'spotlight' | 'grid'>('spotlight');

  // Drawer state: null, 'chat', or 'dossier'
  const [activeDrawer, setActiveDrawer] = useState<'chat' | 'dossier' | null>(null);
  const [revealCurrentAffairs, setRevealCurrentAffairs] = useState<boolean>(false);

  // Transcript & Subtitles
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const transcriptRef = useRef<TranscriptEntry[]>([]);
  const [livePartial, setLivePartial] = useState<{
    speaker: 'panelist' | 'candidate';
    text: string;
  } | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // Fallback text input
  const [typedAnswer, setTypedAnswer] = useState<string>('');

  // Webcam Posture Snapshots
  const [webcamSnapshots, setWebcamSnapshots] = useState<string[]>([]);
  const webcamSnapshotsRef = useRef<string[]>([]);
  const profileRef = useRef<CandidateProfile>(profile);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    webcamSnapshotsRef.current = webcamSnapshots;
  }, [webcamSnapshots]);

  // Session Timer
  const [sessionSeconds, setSessionSeconds] = useState<number>(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Error Banner
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  // UI Delight states: Sound Mute, Greenroom Mic Test, Done Speaking feedback & Baton Handoff Toast
  const [isSoundMuted, setIsSoundMuted] = useState<boolean>(false);
  const [isTestingMic, setIsTestingMic] = useState<boolean>(false);
  const [micTestLevel, setMicTestLevel] = useState<number>(0);
  const [micTestError, setMicTestError] = useState<string | null>(null);
  const [tipIndex, setTipIndex] = useState<number>(0);
  const micTestStreamRef = useRef<MediaStream | null>(null);
  const micTestCtxRef = useRef<AudioContext | null>(null);
  const micTestRafRef = useRef<number | null>(null);

  const [doneSpeakingFlash, setDoneSpeakingFlash] = useState<boolean>(false);
  const [handoffBanner, setHandoffBanner] = useState<{
    fromName: string;
    toName: string;
    toTitle: string;
  } | null>(null);
  const activeSeatRef = useRef<PanelSeatId>(1);
  const handoffTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopMicTest = useCallback(() => {
    if (micTestRafRef.current !== null) {
      cancelAnimationFrame(micTestRafRef.current);
      micTestRafRef.current = null;
    }
    if (micTestStreamRef.current) {
      micTestStreamRef.current.getTracks().forEach((t) => t.stop());
      micTestStreamRef.current = null;
    }
    if (micTestCtxRef.current) {
      micTestCtxRef.current.close().catch(() => {});
      micTestCtxRef.current = null;
    }
    setIsTestingMic(false);
    setMicTestLevel(0);
  }, []);

  const toggleMicTest = useCallback(async () => {
    if (isTestingMic) {
      stopMicTest();
      return;
    }
    setMicTestError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micTestStreamRef.current = stream;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      micTestCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      setIsTestingMic(true);

      const tick = () => {
        if (!micTestCtxRef.current) return;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        setMicTestLevel(Math.min(1, rms * 5));
        micTestRafRef.current = requestAnimationFrame(tick);
      };
      micTestRafRef.current = requestAnimationFrame(tick);
    } catch {
      setMicTestError('Microphone permission blocked or unavailable.');
      stopMicTest();
    }
  }, [isTestingMic, stopMicTest]);

  useEffect(() => {
    if (status !== 'idle') return;
    const interval = setInterval(() => {
      setTipIndex((prev) => (prev + 1) % GREENROOM_TIPS.length);
    }, 7000);
    return () => clearInterval(interval);
  }, [status]);

  useEffect(() => {
    queueMicrotask(() => {
      setIsSoundMuted(isUiSoundMuted());
    });
    return () => {
      stopMicTest();
    };
  }, [stopMicTest]);

  const handleToggleSound = () => {
    const next = !isSoundMuted;
    setIsSoundMuted(next);
    setUiSoundMuted(next);
  };

  useEffect(() => {
    activeSeatRef.current = activeSeat;
  }, [activeSeat]);

  // 1. Initialize from sessionStorage on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      const storedProfile = sessionStorage.getItem('ibps_candidate_profile');
      if (storedProfile) {
        const parsed: CandidateProfile = JSON.parse(storedProfile);
        queueMicrotask(() => {
          setProfile(parsed);
          const initial = (parsed.drillSeat || 1) as PanelSeatId;
          setActiveSeat(initial);
          activeSeatRef.current = initial;
        });
      }
      const storedDossier = sessionStorage.getItem('ibps_dossier');
      if (storedDossier) {
        const parsed = JSON.parse(storedDossier);
        queueMicrotask(() => {
          setDossier(parsed);
        });
      }
    } catch (err) {
      console.warn('Error reading sessionStorage data:', err);
    }
  }, []);

  // 2. Timer management
  useEffect(() => {
    if (status !== 'idle' && status !== 'completed' && status !== 'error') {
      if (!timerRef.current) {
        timerRef.current = setInterval(() => {
          setSessionSeconds((sec) => sec + 1);
        }, 1000);
      }
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [status]);

  // 3. Auto-scroll transcript feed
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript, livePartial, activeDrawer]);

  // Format MM:SS
  const formatTime = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60)
      .toString()
      .padStart(2, '0');
    const secs = (totalSeconds % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  };

  // 4. Start / Connect Live Interview Board
  const startInterview = async () => {
    stopMicTest();
    setErrorMessage(null);
    setStatus('connecting');
    setActiveSessionInfo(null);
    setTranscript([]);
    transcriptRef.current = [];
    setLivePartial(null);

    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('ibps_evaluation_report');
      sessionStorage.removeItem('ibps_transcript');
    }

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

      setErrorMessage(null);
      setErrorCode(null);

      const res = await fetch('/api/token', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sessionMode: profile.drillSeat ? 'drill' : 'full',
          drillSeat: profile.drillSeat ?? null,
        }),
      });

      let token: string | undefined = undefined;
      let discoveredModel: string | undefined = undefined;
      let discoveredVoices: PanelistVoiceMap | undefined = undefined;

      if (res.ok) {
        const tokenData = await res.json();
        token = tokenData.token;
        discoveredModel = tokenData.model;
        discoveredVoices = tokenData.voices;
      } else {
        if (res.status === 401) {
          router.push('/auth/sign-in?redirectTo=/room');
          return;
        }
        const errJson = await res.json().catch(() => ({}));
        if (res.status === 402) {
          setErrorCode(errJson.code || 'INSUFFICIENT_CREDITS');
          throw new Error(
            errJson.error ||
              'No session credits remaining. Visit Pricing to unlock more interviews.'
          );
        }
        if (customKey) {
          token = customKey;
        } else {
          throw new Error(
            errJson.error ||
              'Unable to obtain Gemini Live session token. Please ensure GEMINI_API_KEY is configured or enter your API key.'
          );
        }
      }

      const ctrl = new PanelBoardLiveController({
        apiKey: token,
        model: discoveredModel,
        voices: discoveredVoices,
        profile,
        dossier,
        initialSeat: (profile.drillSeat || 1) as PanelSeatId,
        callbacks: {
          onStatusChange: (newStatus) => {
            setStatus(newStatus);
          },
          onSessionInfoChange: (info) => {
            setActiveSessionInfo(info);
          },
          onActiveSeatChange: (seat) => {
            const prevSeat = activeSeatRef.current;
            if (prevSeat !== seat) {
              const fromName = PANELISTS_BY_SEAT[prevSeat]?.name || `Seat ${prevSeat}`;
              const nextPanelist = PANELISTS_BY_SEAT[seat] || PANELISTS[0];
              setHandoffBanner({
                fromName,
                toName: nextPanelist.name,
                toTitle: nextPanelist.title,
              });
              if (handoffTimerRef.current) {
                clearTimeout(handoffTimerRef.current);
              }
              handoffTimerRef.current = setTimeout(() => {
                setHandoffBanner(null);
              }, 3200);

              import('@/lib/ui-sound')
                .then((m) => m.playHandoffTick?.())
                .catch(() => {});
            }
            if (panelistSpeakingTimerRef.current) {
              clearTimeout(panelistSpeakingTimerRef.current);
              panelistSpeakingTimerRef.current = null;
            }
            setPanelistSpeaking(false);
            setPanelistAudioLevel(0);
            setActiveSeat(seat);
            activeSeatRef.current = seat;
            setLivePartial(null);
          },
          onAudioLevel: (speaker, level) => {
            if (speaker === 'panelist') {
              setPanelistAudioLevel(level);
              if (level > 0.04) {
                if (panelistSpeakingTimerRef.current) {
                  clearTimeout(panelistSpeakingTimerRef.current);
                  panelistSpeakingTimerRef.current = null;
                }
                setPanelistSpeaking(true);
              } else {
                if (!panelistSpeakingTimerRef.current) {
                  panelistSpeakingTimerRef.current = setTimeout(() => {
                    setPanelistSpeaking(false);
                    panelistSpeakingTimerRef.current = null;
                  }, 650);
                }
              }
            } else {
              setCandidateAudioLevel(level);
            }
          },
          onTranscriptUpdate: (entries, partial) => {
            const copy = [...entries];
            transcriptRef.current = copy;
            setTranscript(copy);
            setLivePartial(partial || null);
          },
          onInterviewComplete: () => {
            void endInterview();
          },
          onError: (err) => {
            console.error('Gemini Live Board Error:', err);
            setErrorMessage(err.message || 'Error occurred during live interview turn.');
          },
        },
      });

      controllerRef.current = ctrl;
      setController(ctrl);
      await ctrl.start();
    } catch (err: unknown) {
      const error = err instanceof Error ? err : new Error(String(err));
      console.error('Failed to start interview:', error);
      setStatus('error');
      setErrorMessage(error.message);
    }
  };

  // 5. Mic Toggle
  const toggleMic = () => {
    if (!controller) return;
    const nextMuted = !isMicMuted;
    controller.setMicMuted(nextMuted);
    setIsMicMuted(nextMuted);
  };

  // 6. Manual Handoff to Next Member
  const handlePassMic = (targetSeat?: PanelSeatId) => {
    if (!controller) return;
    controller.manualHandoff(targetSeat);
  };

  // 7. Interruption / Barge-In
  const handleBargeIn = () => {
    if (!controller) return;
    controller.interrupt();
    setPanelistSpeaking(false);
  };

  // 8. Fallback text input send
  const handleSendText = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!controller || !typedAnswer.trim()) return;
    controller.sendCandidateText(typedAnswer.trim());
    setTypedAnswer('');
  };

  // 9. Simulate Demo Answer helper
  const handleSimulateDemo = () => {
    if (!controller) return;
    const sample = DEMO_RESPONSES[activeSeat] || DEMO_RESPONSES[1];
    controller.sendCandidateText(sample);
  };

  // 10. End & Generate Scorecard
  const endInterview = useCallback(async () => {
    const activeCtrl = controllerRef.current;
    let finalTranscript = transcriptRef.current;
    if (activeCtrl) {
      finalTranscript = activeCtrl.getTranscript();
      await activeCtrl.disconnect();
      controllerRef.current = null;
      setController(null);
    }
    setActiveSessionInfo(null);

    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('ibps_evaluation_report');
      sessionStorage.setItem('ibps_transcript', JSON.stringify(finalTranscript));
      sessionStorage.setItem('ibps_webcam_snapshots', JSON.stringify(webcamSnapshotsRef.current));
      sessionStorage.setItem('ibps_candidate_profile', JSON.stringify(profileRef.current));
    }

    router.push('/report');
  }, [router]);

  const activePanelist = PANELISTS_BY_SEAT[activeSeat] || PANELISTS[0];
  const otherPanelists = PANELISTS.filter((p) => p.seat !== activeSeat);
  const isCallLive =
    status === 'connected' ||
    status === 'speaking' ||
    status === 'listening' ||
    status === 'switching';
  const activeVoiceLabel = activeSessionInfo
    ? activeSessionInfo.voice.source === 'catalog'
      ? `Voice: ${activeSessionInfo.voice.displayName || activeSessionInfo.voice.voiceName} · Indian English`
      : `Voice: ${activeSessionInfo.voice.displayName || activeSessionInfo.voice.voiceName}`
    : undefined;
  const activeSessionTooltip = activeSessionInfo
    ? `${activeSessionInfo.model} · ${activeVoiceLabel}`
    : undefined;
  const activeModelShortLabel = activeSessionInfo?.model.startsWith('gemini-4-live')
    ? '4 Live'
    : activeSessionInfo?.model.startsWith('gemini-3.8-live')
    ? '3.8 Live'
    : activeSessionInfo?.model;

  // 11. Done Speaking Action (Manual Turn Completion via Button or Spacebar)
  const handleDoneSpeaking = useCallback(() => {
    if (!isCallLive || panelistSpeaking) return;

    try {
      controller?.finishCandidateTurn();
    } catch (err) {
      console.warn('finishCandidateTurn failed:', err);
    }

    setDoneSpeakingFlash(true);
    setTimeout(() => {
      setDoneSpeakingFlash(false);
    }, 1200);
  }, [controller, isCallLive, panelistSpeaking]);

  // Spacebar keyboard listener for Done Speaking
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const target = document.activeElement as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (isCallLive && !panelistSpeaking) {
        e.preventDefault();
        handleDoneSpeaking();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleDoneSpeaking, isCallLive, panelistSpeaking]);

  // Stable Hold-Timer (Hysteresis) Note-Taking Hint Generator for Co-Panelists (2500ms hold)
  const [activeNoteHint, setActiveNoteHint] = useState<{ seat: PanelSeatId; text: string } | null>(null);
  const noteHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isCallLive) {
      if (noteHintTimerRef.current) {
        clearTimeout(noteHintTimerRef.current);
        noteHintTimerRef.current = null;
      }
      queueMicrotask(() => setActiveNoteHint(null));
      return;
    }

    const isSpeaking = candidateAudioLevel > 0.04 || livePartial?.speaker === 'candidate';
    if (!isSpeaking) return;

    const text = (livePartial?.speaker === 'candidate' ? livePartial.text : '').toLowerCase();

    // Default target: next seat in line
    let targetSeat = (activeSeat < 4 ? activeSeat + 1 : 1) as PanelSeatId;
    let hint = 'Jotting evaluation notes...';

    if (
      text.includes('rbi') ||
      text.includes('repo') ||
      text.includes('npa') ||
      text.includes('inflation') ||
      text.includes('crr') ||
      text.includes('policy') ||
      text.includes('monetary')
    ) {
      targetSeat = activeSeat === 2 ? 1 : 2;
      hint = 'Noting RBI policy response...';
    } else if (
      text.includes('degree') ||
      text.includes('academic') ||
      text.includes('economics') ||
      text.includes('college') ||
      text.includes('study') ||
      text.includes('research')
    ) {
      targetSeat = activeSeat === 3 ? 1 : 3;
      hint = 'Reviewing academic points...';
    } else if (
      text.includes('rural') ||
      text.includes('kisan') ||
      text.includes('branch') ||
      text.includes('customer') ||
      text.includes('hindi') ||
      text.includes('situation')
    ) {
      targetSeat = activeSeat === 4 ? 1 : 4;
      hint = 'Evaluating situational readiness...';
    } else if (
      text.includes('career') ||
      text.includes('bank') ||
      text.includes('psu') ||
      text.includes('motivation') ||
      text.includes('leadership')
    ) {
      targetSeat = activeSeat === 1 ? 2 : 1;
      hint = 'Noting career motivation...';
    }

    queueMicrotask(() => setActiveNoteHint({ seat: targetSeat, text: hint }));

    if (noteHintTimerRef.current) {
      clearTimeout(noteHintTimerRef.current);
    }
    noteHintTimerRef.current = setTimeout(() => {
      setActiveNoteHint(null);
      noteHintTimerRef.current = null;
    }, 2500);
  }, [candidateAudioLevel, livePartial, isCallLive, activeSeat]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (noteHintTimerRef.current) clearTimeout(noteHintTimerRef.current);
      if (panelistSpeakingTimerRef.current) clearTimeout(panelistSpeakingTimerRef.current);
    };
  }, []);

  // Question counts per seat tracked from transcript
  const questionsAskedBySeat = React.useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const entry of transcript) {
      if (entry.speaker === 'panelist' && entry.seat) {
        counts[entry.seat] = (counts[entry.seat] || 0) + 1;
      }
    }
    return counts;
  }, [transcript]);

  const isDrillMode = Boolean(profile.drillSeat);
  const questionQuota = getQuestionQuotaForProfile(profile);

  // Last turn for live subtitle display when captions are on
  const latestTurn =
    transcript.length > 0 ? transcript[transcript.length - 1] : null;

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#FAFAFA] text-[#18181B] select-none">
      {/* Top Minimal Header */}
      <header className="h-12 px-5 flex items-center justify-between border-b border-[#E4E4E7] bg-white shrink-0 z-30">
        {/* Left: Brand & Room title + Status Indicator */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid grid-cols-2 gap-0.5 shrink-0" aria-hidden="true">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#E11D48]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
            </span>
            <span className="font-display font-bold text-base tracking-tight text-[#18181B]">
              Merit
            </span>
            <span className="text-[#D4D4D8] text-xs">/</span>
            <span className="text-xs text-[#18181B] font-medium">
              {profile.name}
            </span>
            <span className="hidden sm:inline text-xs text-[#71717A] font-normal">
              · {profile.targetExam}
            </span>
          </div>

          <div className="h-3 w-px bg-[#E4E4E7] mx-1 hidden sm:block" />

          {/* Status Indicator */}
          <div
            className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F4F4F5] border border-[#E4E4E7] text-[11px] font-medium text-[#52525B]"
            title={activeSessionTooltip}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isCallLive
                  ? 'bg-[#0D9488] animate-pulse'
                  : status === 'connecting'
                  ? 'bg-[#D97706] animate-pulse'
                  : status === 'error'
                  ? 'bg-[#E11D48]'
                  : 'bg-[#A1A1AA]'
              }`}
            />
            <span className="capitalize">
              {status === 'idle' ? 'Standby' : status}
            </span>
          </div>

          {isCallLive && activeModelShortLabel && (
            <div
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F4F4F5] border border-[#E4E4E7] text-[11px] font-medium text-[#52525B]"
              title={activeSessionTooltip}
            >
              <span className="font-mono">{activeModelShortLabel}</span>
              {activeSessionInfo?.voice.source === 'catalog' && (
                <>
                  <span className="w-1 h-1 rounded-full bg-[#D4D4D8]" />
                  <span>en-IN</span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Right: Monospace Session Timer & Active Seat Tag */}
        <div className="flex items-center gap-2.5">
          {profile.boardTemperament === 'stress' && (
            <div className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF7ED] border border-[#FED7AA] text-[11px] font-semibold text-[#C2410C]">
              <Flame className="w-3 h-3" strokeWidth={1.75} />
              <span>Stress Panel</span>
            </div>
          )}

          {/* Active Seat Pill */}
          <div
            className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-xs text-[#52525B]"
            title={activeSessionTooltip}
          >
            <span className="text-[#71717A] font-mono text-[11px]">
              {isDrillMode ? `Drill · Seat ${activeSeat}` : `Seat ${activeSeat}/4`}
            </span>
            <span className="w-1 h-1 rounded-full bg-[#D4D4D8]" />
            <span className="font-semibold text-[#18181B]">{activePanelist.name}</span>
          </div>

          {/* UI Sound Mute Toggle */}
          <button
            type="button"
            onClick={handleToggleSound}
            className="p-1.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-[#71717A] hover:text-[#18181B] hover:bg-[#F4F4F5] transition-colors cursor-pointer"
            title={isSoundMuted ? 'Unmute room chimes' : 'Mute room chimes'}
            aria-label={isSoundMuted ? 'Unmute room chimes' : 'Mute room chimes'}
          >
            {isSoundMuted ? (
              <VolumeX className="w-3.5 h-3.5" strokeWidth={1.75} />
            ) : (
              <Volume2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            )}
          </button>

          {/* Monospace Session Timer */}
          <div className="font-mono text-xs px-2.5 py-1 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-[#18181B] font-medium tracking-wider tabular-nums">
            {formatTime(sessionSeconds)}
          </div>
        </div>
      </header>

      {/* Dismissible Error Banner */}
      {errorMessage && (
        <div className="bg-[#FFF1F2] border-b border-[#FECDD3] px-5 py-2 text-xs text-[#9F1239] flex items-center justify-between gap-3 z-30 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <AlertCircle className="w-4 h-4 text-[#E11D48] shrink-0" strokeWidth={1.75} />
            <span>{errorMessage}</span>
            {errorCode === 'INSUFFICIENT_CREDITS' && (
              <Link
                href="/pricing"
                className="font-semibold underline underline-offset-2 text-[#9F1239] hover:text-[#881337]"
              >
                View Pricing &rarr;
              </Link>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setErrorMessage(null);
              setErrorCode(null);
            }}
            className="text-[#E11D48] hover:text-[#9F1239] p-1 rounded transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {/* Center Video Stage & Right Slide-Over Panel */}
      <div className="flex-1 relative flex overflow-hidden">
        {/* Main Video Stage */}
        <main className="flex-1 relative p-3 md:p-5 flex flex-col overflow-hidden">
          {/* Smooth Baton Handoff Toast Banner */}
          {handoffBanner && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-4 py-2 rounded-full bg-white/95 border border-[#E4E4E7] shadow-lg flex items-center gap-2.5 text-xs text-[#18181B] backdrop-blur-md animate-fade-in">
              <span className="w-2 h-2 rounded-full bg-[#4F46E5] animate-pulse" />
              <span>
                Floor passed to <strong className="font-semibold">{handoffBanner.toName}</strong>{' '}
                <span className="text-[#52525B]">({handoffBanner.toTitle})</span>
              </span>
            </div>
          )}

          {/* Done Speaking Feedback Toast */}
          {doneSpeakingFlash && (
            <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-4 py-2 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] shadow-lg flex items-center gap-2 text-xs text-[#065F46] font-medium backdrop-blur-md animate-fade-in">
              <span className="w-2 h-2 rounded-full bg-[#0D9488] animate-ping" />
              <span>Response logged · Panelist is replying...</span>
            </div>
          )}

          {layoutMode === 'spotlight' ? (
            /* Mode A: Spotlight View (Default) */
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 md:gap-4 h-full min-h-0 overflow-hidden">
              {/* Main Active Speaker Stage */}
              <div className="lg:col-span-8 xl:col-span-9 h-full min-h-0 flex flex-col">
                <PanelistCard
                  panelist={activePanelist}
                  isActive={true}
                  isSpeaking={panelistSpeaking}
                  audioLevel={panelistAudioLevel}
                  canPassMic={isCallLive && !isDrillMode}
                  variant="spotlight"
                  status={status}
                  questionsAsked={questionsAskedBySeat[activeSeat] || 0}
                  questionQuota={questionQuota}
                  onPassMic={() => {
                    const next = (activeSeat < 4 ? activeSeat + 1 : 1) as PanelSeatId;
                    handlePassMic(next);
                  }}
                />
              </div>

              {/* Right Filmstrip Column */}
              <div className="lg:col-span-4 xl:col-span-3 flex flex-col gap-2.5 h-full min-h-0 overflow-y-auto pr-0.5">
                {/* Stacks other 3 panelists */}
                {otherPanelists.map((panelist) => {
                  let contextState = 'Taking notes';
                  if (isDrillMode) {
                    contextState = 'Not in drill';
                  } else if (status === 'idle') {
                    contextState = 'Ready';
                  } else if (panelist.seat < activeSeat) {
                    contextState = 'Completed turn';
                  } else if (
                    panelist.seat === activeSeat + 1 ||
                    (activeSeat === 4 && panelist.seat === 1)
                  ) {
                    contextState = 'Up next';
                  }

                  const hint =
                    !isDrillMode && activeNoteHint?.seat === panelist.seat
                      ? activeNoteHint.text
                      : null;

                  return (
                    <div key={panelist.seat} className={isDrillMode ? 'opacity-45' : ''}>
                      <PanelistCard
                        panelist={panelist}
                        isActive={false}
                        isSpeaking={false}
                        audioLevel={0}
                        canPassMic={isCallLive && !isDrillMode}
                        variant="filmstrip"
                        status={status}
                        filmstripContextState={contextState}
                        questionsAsked={questionsAskedBySeat[panelist.seat] || 0}
                        questionQuota={questionQuota}
                        noteTakingHint={hint}
                        onPassMic={() => handlePassMic(panelist.seat)}
                      />
                    </div>
                  );
                })}

                {/* Docked Candidate Self-View at bottom of Filmstrip */}
                <div className="h-40 md:h-44 w-full shrink-0 mt-auto">
                  <WebcamMirror
                    candidateName={profile.name}
                    isInterviewActive={isCallLive}
                    isMicMuted={isMicMuted}
                    candidateAudioLevel={candidateAudioLevel}
                    isCameraOn={isCameraOn}
                    onToggleCamera={() => setIsCameraOn((prev) => !prev)}
                    onSnapshotsChange={(snaps) => setWebcamSnapshots(snaps)}
                    className="w-full h-full"
                  />
                </div>
              </div>
            </div>
          ) : (
            /* Mode B: Grid View */
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 md:gap-4 h-full min-h-0 overflow-hidden">
              {/* 2x2 equal tiles on the left */}
              <div className="lg:col-span-8 xl:col-span-9 h-full min-h-0 grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                {PANELISTS.map((panelist) => {
                  const isActive = panelist.seat === activeSeat;
                  const dimmedInDrill = isDrillMode && !isActive;
                  const hint =
                    !isDrillMode && !isActive && activeNoteHint?.seat === panelist.seat
                      ? activeNoteHint.text
                      : null;
                  return (
                    <div key={panelist.seat} className={`h-full min-h-0 ${dimmedInDrill ? 'opacity-40' : ''}`}>
                      <PanelistCard
                        panelist={panelist}
                        isActive={isActive}
                        isSpeaking={isActive && panelistSpeaking}
                        audioLevel={isActive ? panelistAudioLevel : 0}
                        canPassMic={isCallLive && !isDrillMode}
                        variant="grid"
                        status={status}
                        questionsAsked={questionsAskedBySeat[panelist.seat] || 0}
                        questionQuota={questionQuota}
                        noteTakingHint={hint}
                        onPassMic={() => {
                          if (isActive) {
                            const next = (activeSeat < 4 ? activeSeat + 1 : 1) as PanelSeatId;
                            handlePassMic(next);
                          } else {
                            handlePassMic(panelist.seat);
                          }
                        }}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Right Sidebar in Grid View: Docked Candidate Self-View + Board Status */}
              <div className="lg:col-span-4 xl:col-span-3 flex flex-col gap-3 h-full min-h-0 overflow-y-auto pr-0.5">
                {/* Docked Candidate Self-View */}
                <div className="h-44 md:h-48 w-full shrink-0">
                  <WebcamMirror
                    candidateName={profile.name}
                    isInterviewActive={isCallLive}
                    isMicMuted={isMicMuted}
                    candidateAudioLevel={candidateAudioLevel}
                    isCameraOn={isCameraOn}
                    onToggleCamera={() => setIsCameraOn((prev) => !prev)}
                    onSnapshotsChange={(snaps) => setWebcamSnapshots(snaps)}
                    className="w-full h-full"
                  />
                </div>

                {/* Board Progression Card */}
                <div className="flex-1 bg-white border border-[#E4E4E7] rounded-2xl p-4 flex flex-col justify-between overflow-y-auto min-h-[160px] shadow-2xs">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-display font-bold text-[#18181B] uppercase tracking-wider">
                        Board Progression
                      </span>
                      <span className="text-[10px] font-mono text-[#71717A]">
                        {isDrillMode ? `Drill Seat ${activeSeat}` : `Seat ${activeSeat} of 4`}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {PANELISTS.map((p) => {
                        const isCurrent = p.seat === activeSeat;
                        const isPast = !isDrillMode && p.seat < activeSeat;
                        const dimmedInDrill = isDrillMode && !isCurrent;
                        return (
                          <div
                            key={p.seat}
                            onClick={() => isCallLive && !isDrillMode && handlePassMic(p.seat)}
                            className={`p-2.5 rounded-xl border flex items-center justify-between text-xs transition ${
                              dimmedInDrill
                                ? 'bg-[#FAFAFA] border-[#E4E4E7] text-[#A1A1AA] opacity-50 cursor-default'
                                : isCurrent
                                ? 'bg-[#EEF2FF] border-[#C7D2FE] text-[#18181B] font-semibold shadow-2xs cursor-pointer'
                                : isPast
                                ? 'bg-[#ECFDF5]/60 border-[#A7F3D0] text-[#065F46] cursor-pointer'
                                : 'bg-white border-[#E4E4E7] text-[#52525B] hover:border-[#D4D4D8] cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-5 h-5 rounded-full flex items-center justify-center font-mono text-[10px] shrink-0 ${
                                  isCurrent
                                    ? 'bg-[#4F46E5] text-white font-bold'
                                    : isPast
                                    ? 'bg-[#0D9488] text-white font-bold'
                                    : 'bg-[#F4F4F5] text-[#71717A]'
                                }`}
                              >
                                {isPast ? '✓' : p.seat}
                              </span>
                              <span className="truncate">{p.name}</span>
                            </div>
                            <span className="text-[10px] shrink-0 font-mono">
                              {dimmedInDrill
                                ? 'Not in drill'
                                : isCurrent
                                ? isCallLive
                                  ? 'Speaking'
                                  : 'Active'
                                : isPast
                                ? 'Done'
                                : 'Next'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#E4E4E7] text-[11px] text-[#71717A] flex items-center justify-between">
                    <span>
                      {profile.sessionMode === 'quick' ? 'Express (2 turns)' : 'Comprehensive (3 turns)'}
                    </span>
                    <span className="text-[#52525B] font-mono">Panel Room 1</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Pre-Entry Greenroom Strip (Mic Check + Rotating Tip before entering) */}
          {status === 'idle' && (
            <div className="mt-3 shrink-0 rounded-2xl border border-[#E4E4E7] bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-2xs">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={toggleMicTest}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                    isTestingMic
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                      : 'bg-[#FAFAFA] border-[#E4E4E7] text-[#18181B] hover:bg-[#F4F4F5]'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{isTestingMic ? 'Stop mic test' : 'Test mic'}</span>
                </button>

                {isTestingMic && (
                  <div className="flex items-end gap-1 h-4" aria-label="Microphone input level">
                    {Array.from({ length: 10 }).map((_, idx) => {
                      const threshold = (idx + 1) * 0.1;
                      const lit = micTestLevel >= threshold * 0.8;
                      return (
                        <span
                          key={idx}
                          className={`w-1 rounded-full transition-all duration-75 ${
                            lit ? 'bg-[#0D9488]' : 'bg-[#E4E4E7]'
                          }`}
                          style={{ height: `${6 + idx}px` }}
                        />
                      );
                    })}
                  </div>
                )}

                {micTestError && (
                  <span className="text-[11px] text-[#E11D48] font-medium">{micTestError}</span>
                )}
              </div>

              <p className="text-[11px] text-[#52525B] truncate max-w-xl">
                <span className="text-[#4F46E5] font-semibold mr-1.5">Board tip:</span>
                {GREENROOM_TIPS[tipIndex]}
              </p>
            </div>
          )}

          {/* Crisp Single-Line Rolling Closed Captions (CC Overlay) */}
          {showCaptions && (livePartial || (panelistSpeaking && latestTurn)) && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 max-w-2xl w-[90%] md:w-auto px-5 py-2.5 rounded-2xl bg-[#18181B]/90 backdrop-blur-md text-white text-center pointer-events-none transition-all z-20 shadow-xl">
              <span className="text-xs font-semibold text-[#C7D2FE] mr-2">
                {livePartial
                  ? livePartial.speaker === 'candidate'
                    ? profile.name
                    : activePanelist.name
                  : activePanelist.name}
                :
              </span>
              <span className="text-sm text-white font-normal">
                {(() => {
                  const captionText = livePartial ? livePartial.text : latestTurn?.text || '';
                  const words = captionText.trim().split(/\s+/).filter(Boolean);
                  const rollingText =
                    words.length > 16 ? '...' + words.slice(-16).join(' ') : captionText;
                  return rollingText;
                })()}
              </span>
            </div>
          )}
        </main>

        {/* Right-Hand Slide-Over Side Panel (Drawer) */}
        {activeDrawer && (
          <aside className="w-80 md:w-96 border-l border-[#E4E4E7] bg-white flex flex-col h-full shrink-0 z-30 transition-all shadow-lg">
            {/* Drawer Header & Tabs */}
            <div className="h-14 px-4 border-b border-[#E4E4E7] flex items-center justify-between shrink-0 bg-white">
              <div className="flex items-center gap-1 bg-[#F4F4F5] p-0.5 rounded-xl border border-[#E4E4E7]">
                <button
                  type="button"
                  onClick={() => setActiveDrawer('chat')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    activeDrawer === 'chat'
                      ? 'bg-white text-[#18181B] shadow-2xs'
                      : 'text-[#71717A] hover:text-[#18181B]'
                  }`}
                >
                  Transcript &amp; Chat
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDrawer('dossier')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    activeDrawer === 'dossier'
                      ? 'bg-white text-[#18181B] shadow-2xs'
                      : 'text-[#71717A] hover:text-[#18181B]'
                  }`}
                >
                  Board Dossier
                </button>
              </div>

              <button
                type="button"
                onClick={() => setActiveDrawer(null)}
                className="p-1.5 rounded-lg hover:bg-[#F4F4F5] text-[#71717A] hover:text-[#18181B] transition cursor-pointer"
                title="Close drawer"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            {/* Tab 1: Transcript & Text Input */}
            {activeDrawer === 'chat' && (
              <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                {/* Transcript Scroll Area */}
                <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#FAFAFA]">
                  {transcript.length === 0 && !livePartial && (
                    <div className="flex flex-col items-center justify-center h-48 text-center text-[#71717A] text-xs">
                      <MessageSquare className="w-6 h-6 mb-2 text-[#A1A1AA]" strokeWidth={1.5} />
                      <p className="font-semibold text-[#18181B]">Board dialogue log</p>
                      <p className="text-[11px] mt-1 text-[#71717A] max-w-[220px]">
                        Verbatim turns and live transcripts will stream here once the interview starts.
                      </p>
                    </div>
                  )}

                  {transcript.map((entry) => (
                    <div
                      key={entry.id}
                      className={`p-3 rounded-xl text-xs space-y-1 ${
                        entry.speaker === 'candidate'
                          ? 'bg-[#EEF2FF] border border-[#C7D2FE] text-[#18181B] ml-4'
                          : entry.speaker === 'panelist'
                          ? 'bg-white border border-[#E4E4E7] text-[#3F3F46] mr-4 shadow-2xs'
                          : 'bg-[#F4F4F5] border border-[#E4E4E7] text-[#71717A] text-center italic py-1.5'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[#18181B]">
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
                      <p className="leading-relaxed whitespace-pre-wrap">{entry.text}</p>
                    </div>
                  ))}

                  {/* Streaming live caption */}
                  {livePartial && (
                    <div
                      className={`p-3 rounded-xl text-xs space-y-1 border border-[#C7D2FE] bg-white animate-pulse ${
                        livePartial.speaker === 'candidate' ? 'ml-4 text-[#18181B]' : 'mr-4 text-[#52525B]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#4F46E5]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5] animate-ping" />
                        <span>
                          {livePartial.speaker === 'candidate'
                            ? `${profile.name} (Speaking...)`
                            : `${activePanelist.name} (Speaking...)`}
                        </span>
                      </div>
                      <p className="leading-relaxed italic">{livePartial.text}</p>
                    </div>
                  )}

                  <div ref={transcriptEndRef} />
                </div>

                {/* Text Fallback Input */}
                <div className="p-3 border-t border-[#E4E4E7] bg-white space-y-2 shrink-0">
                  <form onSubmit={handleSendText} className="flex gap-2">
                    <input
                      type="text"
                      value={typedAnswer}
                      onChange={(e) => setTypedAnswer(e.target.value)}
                      placeholder="Type response (mic fallback)..."
                      disabled={!isCallLive}
                      className="flex-1 px-3 py-2 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] text-xs text-[#18181B] placeholder-[#A1A1AA] focus:outline-none focus:border-[#4F46E5] transition disabled:opacity-40"
                    />
                    <button
                      type="submit"
                      disabled={!typedAnswer.trim() || !isCallLive}
                      className="px-3 py-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-xs transition disabled:opacity-30 flex items-center justify-center cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                  </form>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSimulateDemo}
                      disabled={!isCallLive}
                      className="text-[11px] text-[#71717A] hover:text-[#18181B] underline underline-offset-2 transition disabled:opacity-30 cursor-pointer"
                      title="Insert a sample candidate answer for silent testing"
                    >
                      Demo: insert sample answer (Seat {activeSeat})
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Board Dossier & RBI Rates */}
            {activeDrawer === 'dossier' && (
              <div className="flex-1 p-4 overflow-y-auto space-y-4 text-xs min-h-0 bg-[#FAFAFA]">
                {/* Candidate Summary */}
                <div className="p-3 rounded-xl bg-white border border-[#E4E4E7] space-y-2 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-[#18181B]">{profile.name}</span>
                    <span className="font-mono text-[10px] font-semibold text-[#4F46E5] uppercase">
                      {profile.targetExam}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-[#52525B]">
                    <div>
                      <span className="text-[#71717A] block text-[10px]">Degree</span>
                      <span>
                        {profile.degree} ({profile.stream})
                      </span>
                    </div>
                    <div>
                      <span className="text-[#71717A] block text-[10px]">Hometown</span>
                      <span>
                        {profile.hometown}, {profile.state}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#71717A] block text-[10px]">Graduation</span>
                      <span>{profile.graduationYear}</span>
                    </div>
                    <div>
                      <span className="text-[#71717A] block text-[10px]">Status</span>
                      <span className="capitalize">{profile.careerStatus}</span>
                    </div>
                  </div>
                </div>

                {/* Hometown Facts */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-[#71717A] uppercase tracking-wider">
                    Hometown Facts ({profile.hometown})
                  </span>
                  <ul className="space-y-1">
                    {dossier.hometownFacts.map((fact, i) => (
                      <li
                        key={i}
                        className="p-2.5 rounded-xl bg-white border border-[#E4E4E7] text-[#3F3F46] text-[11px] leading-relaxed"
                      >
                        {fact}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Degree Cross-Questions */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-[#71717A] uppercase tracking-wider">
                    Degree Cross-Questions ({profile.degree})
                  </span>
                  <ul className="space-y-1">
                    {dossier.degreeCrossQuestions.map((q, i) => (
                      <li
                        key={i}
                        className="p-2.5 rounded-xl bg-white border border-[#E4E4E7] text-[#3F3F46] text-[11px] leading-relaxed"
                      >
                        {q}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Adaptive Weakness Focus */}
                {dossier.weaknessFocus && dossier.weaknessFocus.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-[#D97706] uppercase tracking-wider">
                      Adaptive Weakness Focus
                    </span>
                    <ul className="space-y-1">
                      {dossier.weaknessFocus.map((w, i) => (
                        <li
                          key={i}
                          className="p-2.5 rounded-xl bg-[#FEFCE8] border border-[#FDE68A] text-[#92400E] text-[11px] leading-relaxed"
                        >
                          {w}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Preferred Bank Brief */}
                {dossier.preferredBankBrief && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-[#71717A] uppercase tracking-wider">
                      Preferred Bank ({dossier.preferredBankBrief.bankName})
                    </span>
                    <div className="p-2.5 rounded-xl bg-white border border-[#E4E4E7] text-[11px] text-[#52525B] space-y-1">
                      <p>
                        <strong className="text-[#18181B]">HQ:</strong> {dossier.preferredBankBrief.headquarters} ·{' '}
                        <strong className="text-[#18181B]">Head:</strong> {dossier.preferredBankBrief.mdAndCeo}
                      </p>
                      <p className="text-[#71717A] italic">&ldquo;{dossier.preferredBankBrief.tagline}&rdquo;</p>
                    </div>
                  </div>
                )}

                {/* Current Affairs Watchlist (Spoiler-Shielded by Default) */}
                {dossier.currentAffairs && dossier.currentAffairs.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#71717A] uppercase tracking-wider">
                        Current Affairs ({dossier.currentAffairs.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setRevealCurrentAffairs((prev) => !prev)}
                        className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[10px] font-medium text-[#18181B] cursor-pointer"
                      >
                        {revealCurrentAffairs ? (
                          <>
                            <EyeOff className="w-3 h-3" strokeWidth={1.75} />
                            <span>Hide</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3 h-3" strokeWidth={1.75} />
                            <span>Reveal Current Affairs Brief</span>
                          </>
                        )}
                      </button>
                    </div>
                    {revealCurrentAffairs ? (
                      <ul className="space-y-1.5">
                        {dossier.currentAffairs.map((item, i) => (
                          <li
                            key={i}
                            className="p-2.5 rounded-xl bg-white border border-[#E4E4E7] text-[#52525B] text-[11px] space-y-1"
                          >
                            <div className="flex items-center justify-between text-[10px] text-[#71717A] font-mono">
                              <span>{item.dateWindow}</span>
                              <span>Seat {item.targetSeat}</span>
                            </div>
                            <p className="font-semibold text-[#18181B]">{item.headline}</p>
                            {item.verifiedFacts.map((fact, fi) => (
                              <p key={fi} className="text-[#52525B]">
                                • {fact}
                              </p>
                            ))}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-white border border-[#E4E4E7] text-[11px] text-[#71717A] italic">
                        Spoiler-shielded so you answer cold during the viva. Click Reveal to inspect verified news briefs.
                      </div>
                    )}
                  </div>
                )}

                {/* Live RBI Policy Rates & Reference */}
                {(() => {
                  const rates = dossier.liveRbiRates || DEFAULT_LIVE_RBI_RATES;
                  return (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#71717A] uppercase tracking-wider">
                          RBI Rates ({rates.asOf})
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-medium ${
                            dossier.isLiveGrounded
                              ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                              : 'bg-white text-[#52525B] border border-[#E4E4E7]'
                          }`}
                        >
                          {dossier.isLiveGrounded ? 'Live Search' : 'Static Ref'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-center font-mono text-[11px]">
                        <div className="p-2 rounded-xl bg-white border border-[#E4E4E7]">
                          <span className="text-[9px] text-[#71717A] block">Repo</span>
                          <span className="text-[#18181B] font-semibold">{rates.repoRate}</span>
                        </div>
                        <div className="p-2 rounded-xl bg-white border border-[#E4E4E7]">
                          <span className="text-[9px] text-[#71717A] block">SDF</span>
                          <span className="text-[#18181B] font-semibold">{rates.sdfRate}</span>
                        </div>
                        <div className="p-2 rounded-xl bg-white border border-[#E4E4E7]">
                          <span className="text-[9px] text-[#71717A] block">MSF</span>
                          <span className="text-[#18181B] font-semibold">{rates.msfRate}</span>
                        </div>
                        <div className="p-2 rounded-xl bg-white border border-[#E4E4E7]">
                          <span className="text-[9px] text-[#71717A] block">CRR</span>
                          <span className="text-[#18181B] font-semibold">{rates.crr}</span>
                        </div>
                        <div className="p-2 rounded-xl bg-white border border-[#E4E4E7]">
                          <span className="text-[9px] text-[#71717A] block">SLR</span>
                          <span className="text-[#18181B] font-semibold">{rates.slr}</span>
                        </div>
                        <div className="p-2 rounded-xl bg-white border border-[#E4E4E7]">
                          <span className="text-[9px] text-[#71717A] block">Bank Rate</span>
                          <span className="text-[#18181B] font-semibold">{rates.bankRate}</span>
                        </div>
                      </div>
                      <pre className="p-3 rounded-xl bg-white border border-[#E4E4E7] text-[11px] font-mono text-[#52525B] whitespace-pre-wrap leading-relaxed">
                        {dossier.rbiQuickRef}
                      </pre>
                      <p className="text-[10px] text-[#B45309] leading-relaxed">
                        AI-fetched or static reference figures may lag official MPC announcements.
                        Verify at rbi.org.in.
                      </p>
                    </div>
                  );
                })()}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Control Bar */}
      <footer className="h-20 px-6 flex items-center justify-between border-t border-[#E4E4E7] bg-white shrink-0 z-30">
        {/* Left: Meeting Metadata & Layout Switcher Pill */}
        <div className="hidden md:flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-display font-bold text-[#18181B]">IBPS PO Board</span>
            <span className="text-[#D4D4D8]">·</span>
            <span className="text-[#71717A]">Panel Room 1</span>
          </div>

          <div className="h-3.5 w-px bg-[#E4E4E7]" />

          {/* Layout Switcher Pill: Spotlight | Grid */}
          <div className="flex items-center p-0.5 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] text-xs">
            <button
              type="button"
              onClick={() => setLayoutMode('spotlight')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition cursor-pointer ${
                layoutMode === 'spotlight'
                  ? 'bg-white text-[#18181B] font-semibold shadow-2xs'
                  : 'text-[#71717A] hover:text-[#18181B]'
              }`}
              title="Spotlight view: Focus on active speaker"
            >
              <Layout className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Spotlight</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('grid')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition cursor-pointer ${
                layoutMode === 'grid'
                  ? 'bg-white text-[#18181B] font-semibold shadow-2xs'
                  : 'text-[#71717A] hover:text-[#18181B]'
              }`}
              title="Grid view: View all panelists"
            >
              <LayoutGrid className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Grid</span>
            </button>
          </div>
        </div>

        {/* Center Control Dock */}
        <div className="flex items-center gap-2.5 mx-auto lg:mx-0">
          {!isCallLive && status !== 'connecting' ? (
            <button
              type="button"
              onClick={startInterview}
              className="bg-[#18181B] hover:bg-[#27272A] text-white px-6 h-11 rounded-full text-sm font-semibold transition flex items-center gap-2 shadow-[0_2px_0_#000] active:translate-y-0.5 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current text-white" strokeWidth={1.75} />
              <span>Knock &amp; Enter Boardroom</span>
            </button>
          ) : (
            <>
              {/* Mic Mute / Unmute */}
              <button
                type="button"
                onClick={toggleMic}
                className={`h-11 px-4 rounded-full border transition flex items-center justify-center cursor-pointer ${
                  isMicMuted
                    ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#E11D48] hover:bg-[#FFE4E6]'
                    : 'bg-white border-[#E4E4E7] text-[#18181B] hover:bg-[#F4F4F5]'
                }`}
                title={isMicMuted ? 'Unmute microphone' : 'Mute microphone'}
              >
                {isMicMuted ? (
                  <MicOff className="w-4 h-4" strokeWidth={1.75} />
                ) : (
                  <Mic className="w-4 h-4" strokeWidth={1.75} />
                )}
              </button>

              {/* Done Speaking [Space] Pill Button */}
              {isCallLive && !panelistSpeaking && (
                <button
                  type="button"
                  onClick={handleDoneSpeaking}
                  className="h-11 px-4 rounded-full bg-[#EEF2FF] hover:bg-[#E0E7FF] border border-[#C7D2FE] text-[#4F46E5] transition flex items-center gap-2 cursor-pointer shadow-2xs text-xs font-semibold animate-fade-in"
                  title={
                    status === 'speaking'
                      ? 'Nudge panelist to continue (Shortcut: Space)'
                      : 'Signal to panelist that you are finished speaking (Shortcut: Space)'
                  }
                >
                  <Check className="w-4 h-4 text-[#4F46E5]" strokeWidth={2.25} />
                  <span>{status === 'speaking' ? 'Continue Panelist' : 'Done Speaking'}</span>
                  <span className="px-1.5 py-0.5 rounded bg-white border border-[#C7D2FE] font-mono text-[10px] text-[#4F46E5] font-semibold">
                    Space
                  </span>
                </button>
              )}

              {/* Camera On / Off */}
              <button
                type="button"
                onClick={() => setIsCameraOn((prev) => !prev)}
                className={`h-11 px-4 rounded-full border transition flex items-center justify-center cursor-pointer ${
                  !isCameraOn
                    ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#E11D48] hover:bg-[#FFE4E6]'
                    : 'bg-white border-[#E4E4E7] text-[#18181B] hover:bg-[#F4F4F5]'
                }`}
                title={isCameraOn ? 'Turn off camera' : 'Turn on camera'}
              >
                {isCameraOn ? (
                  <Video className="w-4 h-4" strokeWidth={1.75} />
                ) : (
                  <VideoOff className="w-4 h-4" strokeWidth={1.75} />
                )}
              </button>

              {/* Closed Captions Toggle */}
              <button
                type="button"
                onClick={() => setShowCaptions((prev) => !prev)}
                className={`h-11 px-4 rounded-full border transition flex items-center justify-center cursor-pointer ${
                  showCaptions
                    ? 'bg-[#18181B] border-[#18181B] text-white'
                    : 'bg-white border-[#E4E4E7] text-[#71717A] hover:bg-[#F4F4F5]'
                }`}
                title={showCaptions ? 'Turn off captions' : 'Turn on captions'}
              >
                <Subtitles className="w-4 h-4" strokeWidth={1.75} />
              </button>

              {/* Interrupt / Barge-In Speaker */}
              <button
                type="button"
                onClick={handleBargeIn}
                className="h-11 px-4 rounded-full border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-[#52525B] hover:text-[#18181B] transition flex items-center gap-2 cursor-pointer"
                title="Interrupt current speaker immediately"
              >
                <Hand className="w-4 h-4" strokeWidth={1.75} />
                <span className="hidden sm:inline text-xs font-semibold">Interrupt</span>
              </button>

              {/* Next Panelist / Pass Mic (hidden in Single-Seat Drill Mode) */}
              {!isDrillMode && (
                <button
                  type="button"
                  onClick={() => {
                    const next = (activeSeat < 4 ? activeSeat + 1 : 1) as PanelSeatId;
                    handlePassMic(next);
                  }}
                  className="h-11 px-4 rounded-full border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-[#18181B] transition flex items-center gap-1.5 cursor-pointer"
                  title={`Pass mic to Seat ${activeSeat < 4 ? activeSeat + 1 : 1}`}
                >
                  <span className="text-xs font-semibold">Pass Mic</span>
                  <SkipForward className="w-3.5 h-3.5 text-[#71717A]" strokeWidth={1.75} />
                </button>
              )}

              {/* End Call & View Scorecard */}
              <button
                type="button"
                onClick={endInterview}
                className="bg-[#E11D48] hover:bg-[#BE123C] text-white px-5 h-11 rounded-full text-xs font-semibold flex items-center gap-2 shadow-sm transition cursor-pointer"
                title="Conclude interview and generate score report"
              >
                <PhoneOff className="w-4 h-4" strokeWidth={1.75} />
                <span className="hidden sm:inline">End Call</span>
              </button>
            </>
          )}
        </div>

        {/* Right: Drawer Toggles */}
        <div className="flex items-center gap-2">
          {/* Transcript & Chat Drawer Toggle */}
          <button
            type="button"
            onClick={() =>
              setActiveDrawer((prev) => (prev === 'chat' ? null : 'chat'))
            }
            className={`px-3.5 h-11 rounded-full border transition flex items-center gap-2 relative cursor-pointer ${
              activeDrawer === 'chat'
                ? 'bg-[#EEF2FF] border-[#C7D2FE] text-[#4F46E5]'
                : 'bg-white border-[#E4E4E7] text-[#18181B] hover:bg-[#F4F4F5]'
            }`}
            title="Toggle Transcript & Chat Drawer"
          >
            <MessageSquare className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden sm:inline text-xs font-semibold">Chat</span>
            {transcript.length > 0 && (
              <span className="font-mono text-[10px] bg-[#F4F4F5] px-1.5 py-0.2 rounded-full border border-[#E4E4E7] text-[#18181B]">
                {transcript.length}
              </span>
            )}
          </button>

          {/* Dossier Drawer Toggle */}
          <button
            type="button"
            onClick={() =>
              setActiveDrawer((prev) => (prev === 'dossier' ? null : 'dossier'))
            }
            className={`px-3.5 h-11 rounded-full border transition flex items-center gap-2 cursor-pointer ${
              activeDrawer === 'dossier'
                ? 'bg-[#EEF2FF] border-[#C7D2FE] text-[#4F46E5]'
                : 'bg-white border-[#E4E4E7] text-[#18181B] hover:bg-[#F4F4F5]'
            }`}
            title="Toggle Pre-Interview Dossier & RBI Rates"
          >
            <FileText className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden sm:inline text-xs font-semibold">Dossier</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
