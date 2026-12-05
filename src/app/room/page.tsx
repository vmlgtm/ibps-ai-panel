'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  CandidateProfile,
  PanelistVoiceMap,
  PanelSeatId,
  PreInterviewDossier,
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
  createUnlockedAudioContext,
  LiveSessionStatus,
  MicInputMode,
  PanelBoardLiveController,
} from '@/lib/gemini-live-client';
import {
  isUiSoundMuted,
  playSpeakerTestChime,
  setUiSoundMuted,
  unlockUiAudio,
} from '@/lib/ui-sound';
import { PanelistCard } from '@/components/PanelistCard';
import { WebcamMirror } from '@/components/WebcamMirror';
import { InAppBrowserBanner } from '@/components/InAppBrowserBanner';
import { authClient } from '@/lib/auth/client';
import { getOrCreateClientDeviceId } from '@/lib/device-id';
import {
  clearDrillTracking,
  trackDrillComplete,
  trackDrillStart,
} from '@/lib/analytics';
import {
  getActiveSessionItem,
  removeActiveSessionItem,
  setActiveSessionItem,
} from '@/lib/session-storage';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Subtitles,
  Hand,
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
  RotateCcw,
  PauseCircle,
  Radio,
  MoreHorizontal,
  ArrowLeft,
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
    'RBI 64th MPC (2–4 Dec 2026): Repo hiked 50 bps from 5.50% to 6.00% (5–1 vote, one member preferring 25 bps); SDF 5.75%, MSF/Bank Rate 6.25%, stance "calibrated tightening"',
    'Priority Sector Lending (PSL) sub-targets for small & marginal farmers',
    'Asset quality management: SMA-0/1/2 triggers and SARFAESI 2002 recovery',
  ],
  rbiQuickRef: RBI_FACTSHEET_SUMMARY,
};

export default function BoardroomPage() {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = authClient.useSession();

  // Profile & Dossier State
  const [profile, setProfile] = useState<CandidateProfile>(() => ({
    ...SAMPLE_PROFILES[0],
    name: 'Candidate',
    drillSeat: 1,
    isFreeTrial: true,
    sessionMode: 'quick',
  }));
  const [dossier, setDossier] = useState<PreInterviewDossier>(DEFAULT_DOSSIER);

  // Live Interview Board State
  const [controller, setController] = useState<PanelBoardLiveController | null>(null);
  const controllerRef = useRef<PanelBoardLiveController | null>(null);
  const [status, setStatus] = useState<LiveSessionStatus>('idle');
  const [activeSeat, setActiveSeat] = useState<PanelSeatId>(1);
  const [panelistSpeaking, setPanelistSpeaking] = useState<boolean>(false);
  const panelistSpeakingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isMicMuted, setIsMicMuted] = useState<boolean>(false);
  const [isCameraOn, setIsCameraOn] = useState<boolean>(true);
  const [showCaptions, setShowCaptions] = useState<boolean>(true);
  const [layoutMode, setLayoutMode] = useState<'spotlight' | 'grid'>('spotlight');
  const [micDevices, setMicDevices] = useState<Array<{ deviceId: string; label: string }>>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [reconnectingMessage, setReconnectingMessage] = useState<string | null>(null);
  const [deviceNotice, setDeviceNotice] = useState<string | null>(null);
  const deviceNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Drawer & Mobile Responsive State
  const [activeDrawer, setActiveDrawer] = useState<'chat' | 'dossier' | null>(null);
  const [revealCurrentAffairs, setRevealCurrentAffairs] = useState<boolean>(false);
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(false);
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(true);
  const [mobileMoreOpen, setMobileMoreOpen] = useState<boolean>(false);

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

  // Session Timer & Metadata Logging Refs
  const [sessionSeconds, setSessionSeconds] = useState<number>(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const sessionStartedAtRef = useRef<number | null>(null);
  const lastLiveErrorRef = useRef<string | null>(null);

  const reportSessionEnd = useCallback(
    (
      endStatus: 'abandoned' | 'errored',
      endReason: string,
      errMsg?: string,
      useBeacon = false
    ) => {
      const sid = sessionIdRef.current;
      if (!sid) return;
      sessionIdRef.current = null;

      const durationSec = sessionStartedAtRef.current
        ? Math.max(0, Math.round((Date.now() - sessionStartedAtRef.current) / 1000))
        : undefined;
      const payload = JSON.stringify({
        sessionId: sid,
        status: endStatus,
        endReason,
        errorMessage: errMsg ?? lastLiveErrorRef.current ?? undefined,
        durationSec,
        turnCount: transcriptRef.current.length,
      });

      if (useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob([payload], { type: 'application/json' });
        navigator.sendBeacon('/api/sessions/end', blob);
        return;
      }

      void fetch('/api/sessions/end', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    },
    []
  );

  useEffect(() => {
    const handlePageHide = () => {
      if (!sessionIdRef.current) return;
      const hasError = Boolean(lastLiveErrorRef.current);
      reportSessionEnd(
        hasError ? 'errored' : 'abandoned',
        hasError ? 'live_error_unload' : 'page_unload',
        undefined,
        true
      );
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [reportSessionEnd]);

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
  const doneSpeakingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [repeatFlash, setRepeatFlash] = useState<boolean>(false);
  const repeatTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [micInputMode, setMicInputMode] = useState<MicInputMode>('auto');
  const [isPttActive, setIsPttActive] = useState<boolean>(false);
  const [thinkingPauseSeconds, setThinkingPauseSeconds] = useState<number>(0);
  const [answerSeconds, setAnswerSeconds] = useState<number>(0);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');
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

  const refreshMicDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Microphone ${idx + 1}`,
        }));
      setMicDevices(audioInputs);
    } catch {
      // Ignore enumeration errors before permission is granted
    }
  }, []);

  const toggleMicTest = useCallback(async () => {
    if (isTestingMic) {
      stopMicTest();
      return;
    }
    setMicTestError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedMicId ? { deviceId: { ideal: selectedMicId } } : true,
      });
      micTestStreamRef.current = stream;
      void refreshMicDevices();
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
  }, [isTestingMic, refreshMicDevices, selectedMicId, stopMicTest]);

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
      try {
        const savedMode = localStorage.getItem('merit_mic_input_mode');
        if (savedMode === 'auto' || savedMode === 'ptt') {
          setMicInputMode(savedMode);
        }
      } catch {}
      if (typeof window !== 'undefined') {
        const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
        const desktop = window.matchMedia?.('(min-width: 1024px)').matches ?? window.innerWidth >= 1024;
        setIsTouchDevice(coarse);
        setIsDesktopViewport(desktop);
        if (!desktop || coarse) {
          setIsCameraOn(false);
        }
      }
      void refreshMicDevices();
    });

    if (typeof window === 'undefined' || !window.matchMedia) {
      return () => {
        stopMicTest();
      };
    }

    const mq = window.matchMedia('(min-width: 1024px)');
    const onMqChange = (e: MediaQueryListEvent) => {
      setIsDesktopViewport(e.matches);
      if (e.matches) {
        setMobileMoreOpen(false);
      }
    };
    mq.addEventListener('change', onMqChange);

    return () => {
      mq.removeEventListener('change', onMqChange);
      stopMicTest();
    };
  }, [refreshMicDevices, stopMicTest]);

  const handleToggleSound = () => {
    const next = !isSoundMuted;
    setIsSoundMuted(next);
    setUiSoundMuted(next);
  };

  useEffect(() => {
    activeSeatRef.current = activeSeat;
  }, [activeSeat]);

  // 1. Initialize from mobile-safe active session storage and query params on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      const searchParams = new URLSearchParams(window.location.search);
      const seatParam = searchParams.get('seat');
      const modeParam = searchParams.get('mode');
      const requestedFreeSeat = seatParam === '1' || modeParam === 'free';

      const storedProfile = getActiveSessionItem('ibps_candidate_profile');
      if (storedProfile) {
        const parsed: CandidateProfile = JSON.parse(storedProfile);
        const resolved: CandidateProfile = requestedFreeSeat
          ? {
              ...parsed,
              drillSeat: 1,
              isFreeTrial: true,
              sessionMode: 'quick',
            }
          : parsed;
        queueMicrotask(() => {
          setProfile(resolved);
          const initial = (resolved.drillSeat || 1) as PanelSeatId;
          setActiveSeat(initial);
          activeSeatRef.current = initial;
        });
      } else {
        const defaultFreeProfile: CandidateProfile = {
          ...SAMPLE_PROFILES[0],
          name: 'Candidate',
          drillSeat: 1,
          isFreeTrial: true,
          sessionMode: 'quick',
        };
        setActiveSessionItem('ibps_candidate_profile', JSON.stringify(defaultFreeProfile));
        queueMicrotask(() => {
          setProfile(defaultFreeProfile);
          setActiveSeat(1);
          activeSeatRef.current = 1;
        });
      }
      const storedDossier = getActiveSessionItem('ibps_dossier');
      if (storedDossier) {
        const parsed = JSON.parse(storedDossier);
        queueMicrotask(() => {
          setDossier(parsed);
        });
      }
    } catch (err) {
      console.warn('Error reading session data:', err);
    }
  }, []);

  // Clamp unauthenticated visitors to Seat 1 free-trial mode (up to 2 questions)
  useEffect(() => {
    if (sessionPending || session?.user) return;
    queueMicrotask(() => {
      setProfile((prev) => {
        if (prev.drillSeat === 1 && prev.isFreeTrial) return prev;
        const next: CandidateProfile = {
          ...prev,
          drillSeat: 1,
          isFreeTrial: true,
          sessionMode: 'quick',
        };
        setActiveSessionItem('ibps_candidate_profile', JSON.stringify(next));
        return next;
      });
      setActiveSeat(1);
      activeSeatRef.current = 1;
    });
  }, [sessionPending, session?.user]);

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
    // Synchronously unlock Web Audio on user tap BEFORE any async fetch()
    unlockUiAudio();
    const unlockedAudioCtx = createUnlockedAudioContext();
    let audioCtxOwnedByController = false;

    stopMicTest();
    setMobileMoreOpen(false);
    setErrorMessage(null);
    setStatus('connecting');
    setTranscript([]);
    transcriptRef.current = [];
    setLivePartial(null);
    setAnswerSeconds(0);
    setThinkingPauseSeconds(0);
    setIsPttActive(false);

    if (typeof window !== 'undefined') {
      removeActiveSessionItem('ibps_evaluation_report');
      removeActiveSessionItem('ibps_transcript');
    }

    try {
      const customKey =
        typeof window !== 'undefined'
          ? localStorage.getItem('ibps_gemini_api_key') ||
            localStorage.getItem('gemini_api_key') ||
            ''
          : '';

      const deviceId = getOrCreateClientDeviceId();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (customKey) {
        headers['x-gemini-api-key'] = customKey;
      }
      if (deviceId) {
        headers['x-device-id'] = deviceId;
      }

      setErrorMessage(null);
      setErrorCode(null);

      const requestProfile = !session?.user
        ? {
            ...profile,
            drillSeat: 1 as PanelSeatId,
            isFreeTrial: true,
            sessionMode: 'quick' as const,
          }
        : profile;

      const res = await fetch('/api/token', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sessionMode: requestProfile.drillSeat ? 'drill' : 'full',
          drillSeat: requestProfile.drillSeat ?? null,
        }),
      });

      let token: string | undefined = undefined;
      let discoveredModel: string | undefined = undefined;
      let discoveredVoices: PanelistVoiceMap | undefined = undefined;
      let freeScreening = false;
      let isFreeTrial = Boolean(requestProfile.isFreeTrial);

      if (res.ok) {
        const tokenData = await res.json();
        token = tokenData.token;
        discoveredModel = tokenData.model;
        discoveredVoices = tokenData.voices;
        freeScreening = tokenData.freeScreening === true;
        isFreeTrial = Boolean(tokenData.isFreeTrial || tokenData.freeScreening || !session?.user);
        if (typeof tokenData.sessionId === 'string' && tokenData.sessionId) {
          sessionIdRef.current = tokenData.sessionId;
          const startedAtMs =
            typeof tokenData.sessionStartedAt === 'number' ? tokenData.sessionStartedAt : null;
          sessionStartedAtRef.current = startedAtMs;
          lastLiveErrorRef.current = null;
          setActiveSessionItem('ibps_session_id', tokenData.sessionId);
          if (startedAtMs !== null) {
            setActiveSessionItem('ibps_session_started_at', String(startedAtMs));
          }
        }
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
              'Unable to start your interview session right now. Please try again in a moment.'
          );
        }
      }

      const effectiveProfile: CandidateProfile = isFreeTrial
        ? {
            ...requestProfile,
            drillSeat: (requestProfile.drillSeat || 1) as PanelSeatId,
            isFreeTrial: true,
          }
        : requestProfile;
      if (isFreeTrial !== Boolean(profile.isFreeTrial) || effectiveProfile.drillSeat !== profile.drillSeat) {
        setProfile(effectiveProfile);
        profileRef.current = effectiveProfile;
        setActiveSessionItem('ibps_candidate_profile', JSON.stringify(effectiveProfile));
      }

      const ctrl = new PanelBoardLiveController({
        apiKey: token,
        model: discoveredModel,
        voices: discoveredVoices,
        micInputMode,
        micDeviceId: selectedMicId || undefined,
        audioContext: unlockedAudioCtx ?? undefined,
        profile: effectiveProfile,
        dossier,
        initialSeat: (effectiveProfile.drillSeat || 1) as PanelSeatId,
        callbacks: {
          onStatusChange: (newStatus) => {
            setStatus(newStatus);
            if (newStatus !== 'connecting' && newStatus !== 'switching') {
              setReconnectingMessage(null);
            }
            if (newStatus !== 'listening') {
              setIsPttActive(false);
              setThinkingPauseSeconds(0);
              setAnswerSeconds(0);
            }
            if (newStatus === 'listening') {
              setLiveAnnouncement('Your turn to speak');
            } else if (newStatus === 'speaking') {
              setLiveAnnouncement('Panelist preparing reply');
            } else if (newStatus === 'switching') {
              setLiveAnnouncement('Passing microphone to next panelist');
            } else if (newStatus === 'completed') {
              setLiveAnnouncement('Interview concluded');
            }
            if (
              newStatus === 'switching' ||
              newStatus === 'idle' ||
              newStatus === 'completed' ||
              newStatus === 'error'
            ) {
              if (panelistSpeakingTimerRef.current) {
                clearTimeout(panelistSpeakingTimerRef.current);
                panelistSpeakingTimerRef.current = null;
              }
              setPanelistSpeaking(false);
            }
          },
          onThinkingPauseChange: (remainingSeconds) => {
            setThinkingPauseSeconds(remainingSeconds);
            if (remainingSeconds === 0) {
              setLiveAnnouncement('Thinking pause ended, your turn to speak');
            }
          },
          onReconnectingChange: (info) => {
            setReconnectingMessage(info.active ? info.message || 'Reconnecting live audio...' : null);
          },
          onDeviceRecovered: (msg) => {
            setDeviceNotice(msg);
            if (deviceNoticeTimerRef.current) {
              clearTimeout(deviceNoticeTimerRef.current);
            }
            deviceNoticeTimerRef.current = setTimeout(() => {
              setDeviceNotice(null);
              deviceNoticeTimerRef.current = null;
            }, 3000);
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
            setAnswerSeconds(0);
            setThinkingPauseSeconds(0);
            setIsPttActive(false);
            setActiveSeat(seat);
            activeSeatRef.current = seat;
            setLivePartial(null);
          },
          onAudioLevel: (speaker, level) => {
            if (speaker === 'panelist') {
              if (level > 0.04) {
                if (panelistSpeakingTimerRef.current) {
                  clearTimeout(panelistSpeakingTimerRef.current);
                  panelistSpeakingTimerRef.current = null;
                }
                setPanelistSpeaking(true);
              } else if (!panelistSpeakingTimerRef.current) {
                panelistSpeakingTimerRef.current = setTimeout(() => {
                  setPanelistSpeaking(false);
                  panelistSpeakingTimerRef.current = null;
                }, 650);
              }
            }
          },
          onTranscriptUpdate: (entries, partial) => {
            const copy = [...entries];
            transcriptRef.current = copy;
            setTranscript(copy);
            setLivePartial(partial || null);
            if (copy.length > 0) {
              setActiveSessionItem('ibps_transcript', JSON.stringify(copy));
            }
          },
          onInterviewComplete: () => {
            void endInterview();
          },
          onError: (err) => {
            console.error('Gemini Live Board Error:', err);
            const msg = err.message || 'Error occurred during live interview turn.';
            lastLiveErrorRef.current = msg;
            setErrorMessage(msg);
          },
        },
      });

      audioCtxOwnedByController = true;
      controllerRef.current = ctrl;
      setController(ctrl);
      await ctrl.start();
      if (effectiveProfile.drillSeat || freeScreening) {
        trackDrillStart(effectiveProfile.drillSeat ?? 1, isFreeTrial);
      } else {
        clearDrillTracking();
      }
    } catch (err: unknown) {
      const error = err instanceof Error ? err : new Error(String(err));
      console.error('Failed to start interview:', error);
      reportSessionEnd('errored', 'start_failed', error.message);
      setStatus('error');
      setErrorMessage(error.message);
    } finally {
      if (!audioCtxOwnedByController && unlockedAudioCtx && unlockedAudioCtx.state !== 'closed') {
        void unlockedAudioCtx.close().catch(() => {});
      }
    }
  };

  const handleReconnect = async () => {
    if (!controllerRef.current) {
      await startInterview();
      return;
    }
    setErrorMessage(null);
    setErrorCode(null);
    await controllerRef.current.reconnectCurrentSeat();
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

  // 9. End & Generate Scorecard
  const endInterview = useCallback(async () => {
    const activeCtrl = controllerRef.current;
    let finalTranscript = transcriptRef.current;
    if (activeCtrl) {
      finalTranscript = activeCtrl.getTranscript();
      await activeCtrl.disconnect();
      controllerRef.current = null;
      setController(null);
    }

    if (finalTranscript.length === 0) {
      reportSessionEnd('abandoned', 'ended_empty');
      removeActiveSessionItem('ibps_session_id');
      removeActiveSessionItem('ibps_session_started_at');
    } else {
      // Hand off sessionId to /report -> /api/evaluate, and prevent pagehide from marking it abandoned
      sessionIdRef.current = null;
      if (profileRef.current.drillSeat || profileRef.current.isFreeTrial) {
        trackDrillComplete(
          profileRef.current.drillSeat ?? 1,
          Boolean(profileRef.current.isFreeTrial)
        );
      }
    }

    if (typeof window !== 'undefined') {
      removeActiveSessionItem('ibps_evaluation_report');
      setActiveSessionItem('ibps_transcript', JSON.stringify(finalTranscript));
      setActiveSessionItem('ibps_webcam_snapshots', JSON.stringify(webcamSnapshotsRef.current));
      setActiveSessionItem('ibps_candidate_profile', JSON.stringify(profileRef.current));
    }

    router.push('/report');
  }, [reportSessionEnd, router]);

  const activePanelist = PANELISTS_BY_SEAT[activeSeat] || PANELISTS[0];
  const otherPanelists = PANELISTS.filter((p) => p.seat !== activeSeat);
  const isCallLive =
    status === 'connected' ||
    status === 'speaking' ||
    status === 'listening' ||
    status === 'switching';

  // 10. Done Speaking Action (Manual Turn Completion via Button or Spacebar)
  const triggerDoneSpeakingFlash = useCallback(() => {
    setDoneSpeakingFlash(true);
    if (doneSpeakingTimerRef.current) {
      clearTimeout(doneSpeakingTimerRef.current);
    }
    doneSpeakingTimerRef.current = setTimeout(() => {
      setDoneSpeakingFlash(false);
      doneSpeakingTimerRef.current = null;
    }, 1200);
  }, []);

  const handleDoneSpeaking = useCallback(() => {
    if (!isCallLive || panelistSpeaking) return;

    let accepted = false;
    try {
      accepted = controller?.finishCandidateTurn() ?? false;
    } catch (err) {
      console.warn('finishCandidateTurn failed:', err);
    }

    if (!accepted) return;
    triggerDoneSpeakingFlash();
  }, [controller, isCallLive, panelistSpeaking, triggerDoneSpeakingFlash]);

  const handleChangeMicMode = useCallback(
    (nextMode: MicInputMode) => {
      setMicInputMode(nextMode);
      setIsPttActive(false);
      try {
        localStorage.setItem('merit_mic_input_mode', nextMode);
      } catch {}
      controller?.setMicInputMode(nextMode);
      setLiveAnnouncement(
        nextMode === 'ptt'
          ? 'Push-to-Talk enabled. Hold Space to speak.'
          : 'Auto Voice Detection enabled.'
      );
    },
    [controller]
  );

  const handlePttDown = useCallback(() => {
    if (!isCallLive || panelistSpeaking || micInputMode !== 'ptt') return;
    const started = controller?.startPushToTalk() ?? false;
    if (started) {
      setIsPttActive(true);
      setLiveAnnouncement('Recording answer');
    }
  }, [controller, isCallLive, micInputMode, panelistSpeaking]);

  const handlePttUp = useCallback(() => {
    setIsPttActive((wasActive) => {
      if (!wasActive) return false;
      const accepted = controller?.stopPushToTalk() ?? false;
      if (accepted) {
        triggerDoneSpeakingFlash();
      }
      return false;
    });
  }, [controller, triggerDoneSpeakingFlash]);

  const handleToggleThinkingPause = useCallback(() => {
    if (!controller || !isCallLive || panelistSpeaking || status !== 'listening') return;
    if (thinkingPauseSeconds > 0) {
      controller.cancelThinkingPause();
      setLiveAnnouncement('Mic resumed');
    } else {
      const started = controller.startThinkingPause(10);
      if (started) {
        setLiveAnnouncement('Thinking pause started for 10 seconds');
      }
    }
  }, [controller, isCallLive, panelistSpeaking, status, thinkingPauseSeconds]);

  const handleRepeatQuestion = useCallback(() => {
    if (!controller || !isCallLive || panelistSpeaking) return;
    const requested = controller.requestRepeatQuestion();
    if (!requested) return;
    setLiveAnnouncement('Asking panelist to repeat the question');
    setRepeatFlash(true);
    if (repeatTimerRef.current) {
      clearTimeout(repeatTimerRef.current);
    }
    repeatTimerRef.current = setTimeout(() => {
      setRepeatFlash(false);
      repeatTimerRef.current = null;
    }, 1500);
  }, [controller, isCallLive, panelistSpeaking]);

  // Stable 60fps metering callbacks for child visualizers (avoids 10Hz React state churn)
  const getPanelistFrequencyBins = useCallback((target: Uint8Array<ArrayBuffer>) => {
    return controllerRef.current?.getPanelistFrequencyBins(target) ?? false;
  }, []);

  const getCandidateAudioLevel = useCallback(() => {
    return controllerRef.current?.getCandidateAudioLevel() ?? 0;
  }, []);

  const handleSelectMicDevice = useCallback(
    async (nextDeviceId: string) => {
      setSelectedMicId(nextDeviceId);
      if (controllerRef.current && isCallLive) {
        try {
          await controllerRef.current.switchMicDevice(nextDeviceId);
        } catch (err) {
          console.warn('Could not switch microphone device:', err);
        }
      }
    },
    [isCallLive]
  );

  // Warn before accidentally closing/refreshing an active live interview tab
  useEffect(() => {
    if (!isCallLive) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isCallLive]);

  // Answer stopwatch while candidate has the floor
  useEffect(() => {
    if (status !== 'listening' || thinkingPauseSeconds > 0) return;
    const interval = setInterval(() => {
      setAnswerSeconds((sec) => sec + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [status, thinkingPauseSeconds]);

  // Spacebar keyboard listener for Done Speaking (Auto) or Push-to-Talk (PTT)
  useEffect(() => {
    const isTypingTarget = (target: HTMLElement | null) =>
      Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (isTypingTarget(document.activeElement as HTMLElement | null)) return;

      if (micInputMode === 'ptt' && isCallLive && !panelistSpeaking && status === 'listening') {
        e.preventDefault();
        if (!e.repeat) {
          handlePttDown();
        }
        return;
      }

      if (isCallLive && !panelistSpeaking) {
        e.preventDefault();
        handleDoneSpeaking();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || micInputMode !== 'ptt') return;
      if (isTypingTarget(document.activeElement as HTMLElement | null)) return;
      e.preventDefault();
      handlePttUp();
    };

    const handleWindowBlur = () => {
      if (micInputMode === 'ptt') {
        handlePttUp();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [
    handleDoneSpeaking,
    handlePttDown,
    handlePttUp,
    isCallLive,
    micInputMode,
    panelistSpeaking,
    status,
  ]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (panelistSpeakingTimerRef.current) clearTimeout(panelistSpeakingTimerRef.current);
      if (doneSpeakingTimerRef.current) clearTimeout(doneSpeakingTimerRef.current);
      if (repeatTimerRef.current) clearTimeout(repeatTimerRef.current);
      if (deviceNoticeTimerRef.current) clearTimeout(deviceNoticeTimerRef.current);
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

  // Pinned current panelist question so candidate can reference it throughout their answer
  const pinnedQuestion = (() => {
    if (livePartial?.speaker === 'panelist' && livePartial.text.trim()) {
      return {
        speakerName: activePanelist.name,
        text: livePartial.text.trim(),
        isLive: true,
      };
    }

    for (let i = transcript.length - 1; i >= 0; i--) {
      const entry = transcript[i];
      if (entry.speaker === 'panelist' && entry.seat === activeSeat && entry.text.trim()) {
        return {
          speakerName: entry.speakerName,
          text: entry.text.trim(),
          isLive: false,
        };
      }
    }

    for (let i = transcript.length - 1; i >= 0; i--) {
      const entry = transcript[i];
      if (entry.speaker === 'panelist' && entry.text.trim()) {
        return {
          speakerName: entry.speakerName,
          text: entry.text.trim(),
          isLive: false,
        };
      }
    }

    return null;
  })();

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex flex-col bg-[#FAFAFA] text-[#18181B] select-none">
      {/* Top Minimal Header */}
      <header className="min-h-12 pt-safe px-3 sm:px-5 flex items-center justify-between gap-2 border-b border-[#E4E4E7] bg-white shrink-0 z-30">
        {/* Left: Brand & Room title + Status Indicator */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            {!isCallLive && status !== 'connecting' ? (
              <Link
                href="/"
                className="flex items-center gap-1.5 sm:gap-2 hover:opacity-80 transition-opacity shrink-0"
                aria-label="Back to Home"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#71717A] lg:hidden" strokeWidth={1.75} />
                <span className="grid grid-cols-2 gap-0.5 shrink-0" aria-hidden="true">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E11D48]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
                </span>
                <span className="font-display font-bold text-base tracking-tight text-[#18181B]">
                  Merit
                </span>
              </Link>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                <span className="grid grid-cols-2 gap-0.5 shrink-0" aria-hidden="true">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E11D48]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
                </span>
                <span className="font-display font-bold text-base tracking-tight text-[#18181B]">
                  Merit
                </span>
              </div>
            )}
            <span className="text-[#D4D4D8] text-xs shrink-0">/</span>
            <span className="text-xs text-[#18181B] font-medium max-w-[96px] sm:max-w-[180px] truncate">
              {profile.name}
            </span>
            <span className="hidden sm:inline text-xs text-[#71717A] font-normal shrink-0">
              · {profile.targetExam}
            </span>
          </div>

          <div className="h-3 w-px bg-[#E4E4E7] mx-1 hidden sm:block" />

          {/* Status Indicator */}
          <div className="flex items-center gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full bg-[#F4F4F5] border border-[#E4E4E7] text-[11px] font-medium text-[#52525B] shrink-0">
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
            <span>
              {isCallLive
                ? 'Live'
                : status === 'connecting'
                ? 'Connecting'
                : status === 'completed'
                ? 'Ended'
                : status === 'error'
                ? 'Disconnected'
                : 'Ready'}
            </span>
          </div>
        </div>

        {/* Right: Layout, Captions, Sound, Seat & Session Timer */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {profile.boardTemperament === 'stress' && (
            <div className="hidden lg:flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF7ED] border border-[#FED7AA] text-[11px] font-semibold text-[#C2410C]">
              <Flame className="w-3 h-3" strokeWidth={1.75} />
              <span>Stress Panel</span>
            </div>
          )}

          {/* Active Seat Pill */}
          <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-xs text-[#52525B]">
            <span className="text-[#71717A] font-mono text-[11px]">
              {isDrillMode ? `Drill · Seat ${activeSeat}` : `Seat ${activeSeat}/4`}
            </span>
            <span className="w-1 h-1 rounded-full bg-[#D4D4D8]" />
            <span className="font-semibold text-[#18181B]">{activePanelist.name}</span>
          </div>

          {/* Layout Switcher Pill: Spotlight | Grid */}
          <div
            role="group"
            aria-label="Board layout"
            className="hidden sm:flex items-center p-0.5 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] text-[11px]"
          >
            <button
              type="button"
              aria-pressed={layoutMode === 'spotlight'}
              onClick={() => setLayoutMode('spotlight')}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-md transition cursor-pointer ${
                layoutMode === 'spotlight'
                  ? 'bg-white text-[#18181B] font-semibold shadow-2xs'
                  : 'text-[#71717A] hover:text-[#18181B]'
              }`}
              title="Spotlight view: Focus on active speaker"
            >
              <Layout className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden lg:inline">Spotlight</span>
            </button>
            <button
              type="button"
              aria-pressed={layoutMode === 'grid'}
              onClick={() => setLayoutMode('grid')}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-md transition cursor-pointer ${
                layoutMode === 'grid'
                  ? 'bg-white text-[#18181B] font-semibold shadow-2xs'
                  : 'text-[#71717A] hover:text-[#18181B]'
              }`}
              title="Grid view: View all panelists"
            >
              <LayoutGrid className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden lg:inline">Grid</span>
            </button>
          </div>

          {/* Closed Captions & Question Strip Toggle */}
          <button
            type="button"
            aria-pressed={showCaptions}
            onClick={() => setShowCaptions((prev) => !prev)}
            className={`hidden sm:inline-flex p-2 sm:p-1.5 rounded-lg border transition-colors cursor-pointer ${
              showCaptions
                ? 'bg-[#18181B] border-[#18181B] text-white'
                : 'bg-[#FAFAFA] border-[#E4E4E7] text-[#71717A] hover:text-[#18181B] hover:bg-[#F4F4F5]'
            }`}
            title={showCaptions ? 'Hide question strip & captions' : 'Show question strip & captions'}
            aria-label={showCaptions ? 'Hide question strip and captions' : 'Show question strip and captions'}
          >
            <Subtitles className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>

          {/* UI Sound Mute Toggle */}
          <button
            type="button"
            onClick={handleToggleSound}
            className="p-2 sm:p-1.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-[#71717A] hover:text-[#18181B] hover:bg-[#F4F4F5] transition-colors cursor-pointer"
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
          <div className="font-mono text-[11px] sm:text-xs px-2 sm:px-2.5 py-1 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-[#18181B] font-medium tracking-wider tabular-nums">
            {formatTime(sessionSeconds)}
          </div>
        </div>
      </header>

      {status === 'idle' && <InAppBrowserBanner context="general" />}

      {/* Calm Non-Blocking Reconnection / Device Recovery Banner */}
      {reconnectingMessage && (
        <div className="bg-[#FEFCE8] border-b border-[#FDE68A] px-5 py-1.5 text-xs text-[#92400E] flex items-center justify-center gap-2 z-30 shrink-0">
          <span className="w-2 h-2 rounded-full bg-[#D97706] animate-pulse" />
          <span className="font-medium">{reconnectingMessage}</span>
        </div>
      )}
      {!reconnectingMessage && deviceNotice && (
        <div className="bg-[#ECFDF5] border-b border-[#A7F3D0] px-5 py-1.5 text-xs text-[#065F46] flex items-center justify-center gap-2 z-30 shrink-0">
          <span className="w-2 h-2 rounded-full bg-[#0D9488]" />
          <span className="font-medium">{deviceNotice}</span>
        </div>
      )}

      {/* Dismissible Error Banner */}
      {errorMessage && (
        <div className="bg-[#FFF1F2] border-b border-[#FECDD3] px-5 py-2 text-xs text-[#9F1239] flex items-center justify-between gap-3 z-30 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <AlertCircle className="w-4 h-4 text-[#E11D48] shrink-0" strokeWidth={1.75} />
            <span>{errorMessage}</span>
            {(errorCode === 'INSUFFICIENT_CREDITS' ||
              errorCode === 'FREE_TRIAL_USED' ||
              errorCode === 'PAID_SEAT_REQUIRED') && (
              <div className="flex items-center gap-2.5 flex-wrap">
                <Link
                  href="/pricing"
                  className="font-semibold underline underline-offset-2 text-[#9F1239] hover:text-[#881337]"
                >
                  Unlock all 4 panelists (₹199) &rarr;
                </Link>
                {!session?.user && (
                  <Link
                    href="/auth/sign-in?redirectTo=/room"
                    className="font-semibold underline underline-offset-2 text-[#4F46E5] hover:text-[#3730A3]"
                  >
                    Sign in with Google
                  </Link>
                )}
              </div>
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
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-4 py-2 rounded-full bg-white/95 border border-[#E4E4E7] shadow-lg flex items-center gap-2.5 text-xs text-[#18181B] sm:backdrop-blur-md animate-fade-in max-w-[calc(100%-24px)]">
              <span className="w-2 h-2 rounded-full bg-[#4F46E5] animate-pulse shrink-0" />
              <span className="truncate">
                Floor passed to <strong className="font-semibold">{handoffBanner.toName}</strong>{' '}
                <span className="hidden sm:inline text-[#52525B]">({handoffBanner.toTitle})</span>
              </span>
            </div>
          )}

          {/* Done Speaking Feedback Toast */}
          {doneSpeakingFlash && (
            <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-4 py-2 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] shadow-lg flex items-center gap-2 text-xs text-[#065F46] font-medium sm:backdrop-blur-md animate-fade-in whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-[#0D9488] animate-ping shrink-0" />
              <span>Response logged · Panelist is replying...</span>
            </div>
          )}

          {/* Repeat Question Feedback Toast */}
          {repeatFlash && (
            <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-4 py-2 rounded-full bg-[#EEF2FF] border border-[#C7D2FE] shadow-lg flex items-center gap-2 text-xs text-[#4F46E5] font-medium sm:backdrop-blur-md animate-fade-in whitespace-nowrap">
              <RotateCcw className="w-3.5 h-3.5 animate-spin shrink-0" strokeWidth={2} />
              <span>Asking {activePanelist.shortName} to repeat...</span>
            </div>
          )}

          {/* Mobile-First Stage (< lg): 4-Seat Tappable Strip + Full-Bleed Spotlight + Optional PiP */}
          <div className="flex-1 flex flex-col gap-2 min-h-0 overflow-hidden lg:hidden">
            {/* Compact 4-Seat Panelist Strip */}
            <div className="grid grid-cols-4 gap-1.5 shrink-0" role="tablist" aria-label="Panel seats">
              {PANELISTS.map((p) => {
                const isActive = p.seat === activeSeat;
                const dimmedInDrill = isDrillMode && !isActive;
                const canTapToPass = isCallLive && !isDrillMode && !isActive;
                return (
                  <button
                    key={p.seat}
                    type="button"
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => {
                      if (canTapToPass) {
                        handlePassMic(p.seat);
                      }
                    }}
                    className={`min-h-[48px] rounded-xl border px-1.5 py-1.5 flex items-center gap-1.5 text-left transition-all ${
                      canTapToPass ? 'cursor-pointer active:scale-[0.98]' : 'cursor-default'
                    } ${dimmedInDrill ? 'opacity-40' : ''}`}
                    style={{
                      backgroundColor: isActive ? p.tileBg : '#FFFFFF',
                      borderColor: isActive ? p.accentColor : '#E4E4E7',
                      boxShadow: isActive ? `0 0 0 1px ${p.accentColor}33` : undefined,
                    }}
                    title={
                      canTapToPass
                        ? `Tap to pass mic to ${p.name}`
                        : `${p.name} · ${p.shortRole}`
                    }
                  >
                    <div
                      className="w-7 h-7 rounded-lg overflow-hidden shrink-0 border"
                      style={{
                        backgroundColor: p.tileBg,
                        borderColor: isActive ? p.accentColor : p.tileBorder,
                      }}
                    >
                      <Image
                        src={p.avatarSrc}
                        alt={p.name}
                        width={32}
                        height={32}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="text-[10px] font-semibold text-[#18181B] truncate">
                        {p.shortRole}
                      </div>
                      {isActive ? (
                        <div
                          className="text-[9px] font-mono font-semibold truncate"
                          style={{ color: p.accentColor }}
                        >
                          {panelistSpeaking ? 'Speaking' : 'Active'}
                        </div>
                      ) : isDrillMode ? (
                        <div className="text-[9px] font-mono text-[#A1A1AA]">Off</div>
                      ) : (
                        <div className="text-[9px] font-mono text-[#71717A]">
                          {questionsAskedBySeat[p.seat] || 0}/{questionQuota}Q
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Full-Bleed Active Panelist Stage + Optional PiP */}
            <div className="relative flex-1 min-h-0 flex flex-col">
              <PanelistCard
                panelist={activePanelist}
                isActive={true}
                isSpeaking={panelistSpeaking}
                getFrequencyBins={getPanelistFrequencyBins}
                canPassMic={isCallLive && !isDrillMode}
                variant="spotlight"
                status={status}
                questionsAsked={questionsAskedBySeat[activeSeat] || 0}
                questionQuota={questionQuota}
                micInputMode={micInputMode}
                isPttActive={isPttActive}
                thinkingPauseSeconds={thinkingPauseSeconds}
                answerSeconds={answerSeconds}
                isTouchDevice={isTouchDevice}
                onPassMic={() => {
                  const next = (activeSeat < 4 ? activeSeat + 1 : 1) as PanelSeatId;
                  handlePassMic(next);
                }}
              />

              {!isDesktopViewport && isCameraOn && (
                <div className="absolute top-2.5 left-2.5 w-24 aspect-[3/4] z-20 shadow-md rounded-2xl">
                  <WebcamMirror
                    compact
                    candidateName={profile.name}
                    isInterviewActive={isCallLive}
                    isMicMuted={isMicMuted}
                    getCandidateAudioLevel={getCandidateAudioLevel}
                    isCameraOn={isCameraOn}
                    onToggleCamera={() => setIsCameraOn((prev) => !prev)}
                    onSnapshotsChange={(snaps) => setWebcamSnapshots(snaps)}
                    className="w-full h-full"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Desktop Stage (lg+): Preserved Spotlight & Grid Views */}
          <div className="hidden lg:flex flex-1 min-h-0 overflow-hidden">
          {layoutMode === 'spotlight' ? (
            /* Mode A: Spotlight View (Default) */
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 md:gap-4 h-full min-h-0 overflow-hidden">
              {/* Main Active Speaker Stage */}
              <div className="lg:col-span-8 xl:col-span-9 h-full min-h-0 flex flex-col">
                <PanelistCard
                  panelist={activePanelist}
                  isActive={true}
                  isSpeaking={panelistSpeaking}
                  getFrequencyBins={getPanelistFrequencyBins}
                  canPassMic={isCallLive && !isDrillMode}
                  variant="spotlight"
                  status={status}
                  questionsAsked={questionsAskedBySeat[activeSeat] || 0}
                  questionQuota={questionQuota}
                  micInputMode={micInputMode}
                  isPttActive={isPttActive}
                  thinkingPauseSeconds={thinkingPauseSeconds}
                  answerSeconds={answerSeconds}
                  isTouchDevice={isTouchDevice}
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
                        isTouchDevice={isTouchDevice}
                        onPassMic={() => handlePassMic(panelist.seat)}
                      />
                    </div>
                  );
                })}

                {/* Docked Candidate Self-View at bottom of Filmstrip */}
                {isDesktopViewport && (
                  <div className="h-40 md:h-44 w-full shrink-0 mt-auto">
                    <WebcamMirror
                      candidateName={profile.name}
                      isInterviewActive={isCallLive}
                      isMicMuted={isMicMuted}
                      getCandidateAudioLevel={getCandidateAudioLevel}
                      isCameraOn={isCameraOn}
                      onToggleCamera={() => setIsCameraOn((prev) => !prev)}
                      onSnapshotsChange={(snaps) => setWebcamSnapshots(snaps)}
                      className="w-full h-full"
                    />
                  </div>
                )}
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
                  return (
                    <div key={panelist.seat} className={`h-full min-h-0 ${dimmedInDrill ? 'opacity-40' : ''}`}>
                      <PanelistCard
                        panelist={panelist}
                        isActive={isActive}
                        isSpeaking={isActive && panelistSpeaking}
                        getFrequencyBins={isActive ? getPanelistFrequencyBins : undefined}
                        canPassMic={isCallLive && !isDrillMode}
                        variant="grid"
                        status={status}
                        questionsAsked={questionsAskedBySeat[panelist.seat] || 0}
                        questionQuota={questionQuota}
                        isTouchDevice={isTouchDevice}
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
                {isDesktopViewport && (
                  <div className="h-44 md:h-48 w-full shrink-0">
                    <WebcamMirror
                      candidateName={profile.name}
                      isInterviewActive={isCallLive}
                      isMicMuted={isMicMuted}
                      getCandidateAudioLevel={getCandidateAudioLevel}
                      isCameraOn={isCameraOn}
                      onToggleCamera={() => setIsCameraOn((prev) => !prev)}
                      onSnapshotsChange={(snaps) => setWebcamSnapshots(snaps)}
                      className="w-full h-full"
                    />
                  </div>
                )}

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
                    <span className="text-[#52525B] font-mono">{profile.targetExam}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
          </div>

          {/* Pre-Entry Greenroom Strip (Mic + Speaker Check, Device Selector & Tip) */}
          {status === 'idle' && (
            <div className="mt-2 lg:mt-3 shrink-0 rounded-2xl border border-[#E4E4E7] bg-white px-3 sm:px-4 py-2 sm:py-2.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 text-xs shadow-2xs">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                {!session?.user && (
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] text-[11px] font-medium text-[#3730A3] shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5]" />
                    <span>Free mock · 1 panelist · Up to 2 questions</span>
                  </div>
                )}

                {!session?.user && (
                  <input
                    type="text"
                    aria-label="Your name (optional)"
                    value={profile.name === 'Candidate' ? '' : profile.name}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setProfile((prev) => {
                        const updated = {
                          ...prev,
                          name: nextName.trim() ? nextName : 'Candidate',
                        };
                        setActiveSessionItem('ibps_candidate_profile', JSON.stringify(updated));
                        return updated;
                      });
                    }}
                    placeholder="Your name (optional)"
                    className="w-36 sm:w-40 px-2.5 py-1.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] text-base sm:text-xs text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#4F46E5]"
                  />
                )}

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

                <button
                  type="button"
                  onClick={() => playSpeakerTestChime()}
                  className="px-3 py-1.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] hover:bg-[#F4F4F5] text-xs font-semibold text-[#18181B] transition flex items-center gap-1.5 cursor-pointer shrink-0"
                  title="Play a test chime to verify your speakers or headphones"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#4F46E5]" strokeWidth={1.75} />
                  <span>Test speaker</span>
                </button>

                {micDevices.length > 1 && (
                  <select
                    aria-label="Select microphone"
                    value={selectedMicId}
                    onChange={(e) => {
                      void handleSelectMicDevice(e.target.value);
                    }}
                    className="max-w-[180px] px-2.5 py-1.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] text-base sm:text-[11px] font-medium text-[#18181B] focus:outline-none focus:border-[#4F46E5] cursor-pointer truncate"
                    title="Choose microphone input device"
                  >
                    <option value="">Default microphone</option>
                    {micDevices.map((dev) => (
                      <option key={dev.deviceId} value={dev.deviceId}>
                        {dev.label}
                      </option>
                    ))}
                  </select>
                )}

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

              <p className="text-[11px] text-[#52525B] line-clamp-2 sm:truncate max-w-xl">
                <span className="text-[#4F46E5] font-semibold mr-1.5">Board tip:</span>
                {tipIndex === 2 && isTouchDevice
                  ? 'Keep your posture upright and speak clearly toward your phone mic; tap Done Speaking (or use PTT in noisy rooms) when finished.'
                  : GREENROOM_TIPS[tipIndex]}
              </p>
            </div>
          )}

          {/* Pinned Current Question Strip + Live Candidate Speech Preview */}
          {isCallLive && showCaptions && (pinnedQuestion || livePartial) && (
            <div className="mt-2 lg:mt-3 shrink-0 rounded-2xl border border-[#E4E4E7] bg-white/95 sm:backdrop-blur-md px-3 sm:px-4 py-2.5 sm:py-3 shadow-xs transition-all">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: activePanelist.accentColor }}
                  />
                  <span className="text-[11px] font-semibold text-[#18181B] truncate">
                    {pinnedQuestion?.speakerName || activePanelist.name}
                  </span>
                  <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#F4F4F5] text-[#52525B] border border-[#E4E4E7] shrink-0">
                    {pinnedQuestion?.isLive ? 'Speaking live' : 'Current Question'}
                  </span>
                </div>

                {thinkingPauseSeconds > 0 ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono font-semibold text-[#92400E] bg-[#FEFCE8] border border-[#FDE68A] px-2 py-0.5 rounded-full">
                      Thinking pause · {thinkingPauseSeconds}s
                    </span>
                    <button
                      type="button"
                      onClick={handleToggleThinkingPause}
                      className="text-[11px] font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                    >
                      Speak now
                    </button>
                  </div>
                ) : status === 'listening' ? (
                  <div
                    className="flex items-center gap-1.5 text-[11px] font-mono font-medium tabular-nums"
                    title="Aim for 30–60 second structured answers"
                  >
                    <span
                      className={`px-2 py-0.5 rounded-full border ${
                        answerSeconds > 80
                          ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#9F1239]'
                          : answerSeconds >= 60
                          ? 'bg-[#FEFCE8] border-[#FDE68A] text-[#92400E]'
                          : 'bg-[#EEF2FF] border-[#C7D2FE] text-[#4F46E5]'
                      }`}
                    >
                      {formatTime(answerSeconds)} · Ideal 30–60s
                    </span>
                  </div>
                ) : null}
              </div>

              {pinnedQuestion && (
                <p className="text-[13px] text-[#18181B] leading-snug max-h-24 overflow-y-auto select-text">
                  {pinnedQuestion.text}
                </p>
              )}

              {livePartial?.speaker === 'candidate' && livePartial.text.trim() && (
                <div className="mt-1.5 pt-1.5 border-t border-[#F4F4F5] flex items-center gap-2 text-xs text-[#52525B]">
                  <span className="font-semibold text-[#4F46E5] shrink-0">You:</span>
                  <span className="italic truncate">
                    {(() => {
                      const words = livePartial.text.trim().split(/\s+/).filter(Boolean);
                      return words.length > 18
                        ? '...' + words.slice(-18).join(' ')
                        : livePartial.text.trim();
                    })()}
                  </span>
                </div>
              )}
            </div>
          )}
        </main>

        {/* Right-Hand Slide-Over Side Panel (Bottom Sheet on Mobile < lg, Side Panel on Desktop lg+) */}
        {activeDrawer && (
          <div
            onClick={() => setActiveDrawer(null)}
            className="fixed inset-0 z-50 bg-[#18181B]/45 flex flex-col justify-end lg:static lg:inset-auto lg:z-30 lg:bg-transparent lg:block"
          >
            <aside
              onClick={(e) => e.stopPropagation()}
              className="w-full h-[85dvh] rounded-t-2xl pb-safe lg:pb-0 lg:rounded-none lg:h-full lg:w-80 xl:w-96 border-t lg:border-t-0 lg:border-l border-[#E4E4E7] bg-white flex flex-col shrink-0 shadow-2xl lg:shadow-lg overflow-hidden"
            >
              {/* Mobile Bottom-Sheet Drag Handle */}
              <div className="w-10 h-1 rounded-full bg-[#D4D4D8] mx-auto mt-2 mb-0.5 lg:hidden shrink-0" />

              {/* Drawer Header & Tabs */}
              <div className="h-14 px-4 border-b border-[#E4E4E7] flex items-center justify-between shrink-0 bg-white">
                <div className="flex items-center gap-1 bg-[#F4F4F5] p-0.5 rounded-xl border border-[#E4E4E7]">
                  <button
                    type="button"
                    onClick={() => setActiveDrawer('chat')}
                    className={`px-3 py-1.5 lg:py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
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
                    className={`px-3 py-1.5 lg:py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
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
                  aria-label="Close drawer"
                  className="min-w-10 min-h-10 flex items-center justify-center rounded-xl hover:bg-[#F4F4F5] text-[#71717A] hover:text-[#18181B] transition cursor-pointer"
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
                <div className="p-3 border-t border-[#E4E4E7] bg-white shrink-0">
                  <form onSubmit={handleSendText} className="flex gap-2">
                    <input
                      type="text"
                      value={typedAnswer}
                      onChange={(e) => setTypedAnswer(e.target.value)}
                      placeholder="Type response (mic fallback)..."
                      disabled={!isCallLive}
                      className="flex-1 px-3 py-2 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] text-base sm:text-xs text-[#18181B] placeholder-[#A1A1AA] focus:outline-none focus:border-[#4F46E5] transition disabled:opacity-40"
                    />
                    <button
                      type="submit"
                      disabled={!typedAnswer.trim() || !isCallLive}
                      className="px-3 py-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-xs transition disabled:opacity-30 flex items-center justify-center cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                  </form>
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
                          {dossier.isLiveGrounded ? 'Updated' : 'Reference'}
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
                        Reference rates may lag official MPC announcements.
                        Verify at rbi.org.in.
                      </p>
                    </div>
                  );
                })()}
              </div>
            )}
          </aside>
          </div>
        )}
      </div>

      {/* Accessible live status announcements outside the toolbar */}
      <div role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      {/* Mobile Bottom Control Bar (< lg) */}
      <footer className="flex lg:hidden px-3 pt-2 pb-safe items-center gap-2 border-t border-[#E4E4E7] bg-white shrink-0 z-30">
        {!isCallLive && status !== 'connecting' ? (
          status === 'error' && controller ? (
            <>
              <button
                type="button"
                onClick={handleReconnect}
                className="flex-1 h-12 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-semibold transition flex items-center justify-center gap-2 shadow-xs cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                <span>Reconnect Session</span>
              </button>
              <button
                type="button"
                onClick={endInterview}
                aria-label="End Call"
                className="h-12 px-4 rounded-full bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <PhoneOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>End</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={startInterview}
                className="flex-1 h-12 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-sm font-semibold transition flex items-center justify-center gap-2 shadow-[0_2px_0_#000] active:translate-y-0.5 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current text-white" strokeWidth={1.75} aria-hidden="true" />
                <span>Knock &amp; Enter Boardroom</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDrawer((prev) => (prev === 'dossier' ? null : 'dossier'))}
                aria-label="Board Dossier"
                className={`h-12 w-12 shrink-0 rounded-full border transition flex items-center justify-center cursor-pointer ${
                  activeDrawer === 'dossier'
                    ? 'bg-[#EEF2FF] border-[#C7D2FE] text-[#4F46E5]'
                    : 'bg-white border-[#E4E4E7] text-[#18181B]'
                }`}
              >
                <FileText className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </>
          )
        ) : (
          <>
            {/* Mic Mute / Unmute */}
            <button
              type="button"
              aria-pressed={isMicMuted}
              aria-label={isMicMuted ? 'Unmute microphone' : 'Mute microphone'}
              onClick={toggleMic}
              className={`h-12 w-12 shrink-0 rounded-full border transition flex items-center justify-center cursor-pointer ${
                isMicMuted
                  ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#E11D48]'
                  : 'bg-white border-[#E4E4E7] text-[#18181B]'
              }`}
            >
              {isMicMuted ? (
                <MicOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Mic className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>

            {/* Hero Center Action */}
            {status === 'connecting' && !isCallLive ? (
              <div className="flex-1 min-w-0 h-12 rounded-full bg-[#F4F4F5] border border-[#E4E4E7] text-[#52525B] text-xs font-semibold flex items-center justify-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#D97706] animate-pulse" />
                <span>Connecting...</span>
              </div>
            ) : panelistSpeaking ? (
              <button
                type="button"
                aria-label="Interrupt speaker"
                onClick={handleBargeIn}
                className="flex-1 min-w-0 h-12 px-4 rounded-full border border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239] transition flex items-center justify-center gap-2 cursor-pointer text-xs font-semibold"
              >
                <Hand className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Interrupt</span>
              </button>
            ) : micInputMode === 'ptt' && status === 'listening' ? (
              <button
                type="button"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  handlePttDown();
                }}
                onPointerUp={handlePttUp}
                onPointerCancel={handlePttUp}
                className={`flex-1 min-w-0 h-12 px-4 rounded-full border transition flex items-center justify-center gap-2 cursor-pointer text-xs font-semibold touch-none no-touch-callout ${
                  isPttActive
                    ? 'bg-[#0D9488] border-[#0D9488] text-white'
                    : 'bg-[#EEF2FF] border-[#C7D2FE] text-[#4F46E5]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isPttActive ? 'bg-white animate-ping' : 'bg-[#4F46E5]'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">
                  {isPttActive ? 'Release to Send' : 'Hold to Speak'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleDoneSpeaking}
                className="flex-1 min-w-0 h-12 px-4 rounded-full bg-[#EEF2FF] border border-[#C7D2FE] text-[#4F46E5] transition flex items-center justify-center gap-2 cursor-pointer text-xs font-semibold"
              >
                <Check className="w-4 h-4 text-[#4F46E5] shrink-0" strokeWidth={2.25} aria-hidden="true" />
                <span className="truncate">
                  {status === 'speaking' ? 'Continue Panelist' : 'Done Speaking'}
                </span>
              </button>
            )}

            {/* More Controls Sheet Button */}
            <button
              type="button"
              onClick={() => setMobileMoreOpen(true)}
              aria-label="More interview controls"
              className="relative h-12 w-12 shrink-0 rounded-full border border-[#E4E4E7] bg-white text-[#18181B] transition flex items-center justify-center cursor-pointer"
            >
              <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} />
              {(thinkingPauseSeconds > 0 || transcript.length > 0) && (
                <span className="absolute top-2.5 right-2.5 w-1.5 h-1.5 rounded-full bg-[#4F46E5]" />
              )}
            </button>

            {/* End Call */}
            <button
              type="button"
              aria-label="End Call"
              onClick={endInterview}
              className="h-12 w-12 shrink-0 rounded-full bg-[#E11D48] hover:bg-[#BE123C] text-white flex items-center justify-center shadow-sm transition cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </>
        )}
      </footer>

      {/* Mobile "More" Controls Bottom Sheet (< lg) */}
      {mobileMoreOpen && (
        <div
          onClick={() => setMobileMoreOpen(false)}
          className="fixed inset-0 z-50 bg-[#18181B]/45 flex items-end lg:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-2xl bg-white border-t border-[#E4E4E7] px-4 pt-3 pb-safe space-y-4 shadow-2xl animate-fade-in"
          >
            <div className="w-10 h-1 rounded-full bg-[#D4D4D8] mx-auto" />

            <div className="flex items-center justify-between">
              <span className="text-sm font-display font-bold text-[#18181B]">
                Room Controls
              </span>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label="Close room controls"
                className="min-w-10 min-h-10 flex items-center justify-center rounded-xl text-[#71717A] hover:bg-[#F4F4F5]"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            {/* Auto VAD vs Push-to-Talk Switcher */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-[#52525B] block">
                Voice Mode
              </span>
              <div
                role="group"
                aria-label="Microphone mode"
                className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7]"
              >
                <button
                  type="button"
                  aria-pressed={micInputMode === 'auto'}
                  onClick={() => handleChangeMicMode('auto')}
                  className={`h-11 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    micInputMode === 'auto'
                      ? 'bg-white text-[#18181B] shadow-2xs'
                      : 'text-[#71717A]'
                  }`}
                >
                  Auto Voice
                </button>
                <button
                  type="button"
                  aria-pressed={micInputMode === 'ptt'}
                  onClick={() => handleChangeMicMode('ptt')}
                  className={`h-11 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    micInputMode === 'ptt'
                      ? 'bg-[#EEF2FF] text-[#4F46E5] shadow-2xs'
                      : 'text-[#71717A]'
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Push-to-Talk</span>
                </button>
              </div>
            </div>

            {/* 2-Column Action Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!isCallLive || status !== 'listening' || panelistSpeaking}
                onClick={() => {
                  handleToggleThinkingPause();
                  setMobileMoreOpen(false);
                }}
                className={`h-12 px-3 rounded-xl border text-xs font-semibold flex items-center gap-2 transition cursor-pointer disabled:opacity-40 ${
                  thinkingPauseSeconds > 0
                    ? 'bg-[#FEFCE8] border-[#FDE68A] text-[#92400E]'
                    : 'bg-white border-[#E4E4E7] text-[#18181B]'
                }`}
              >
                <PauseCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>{thinkingPauseSeconds > 0 ? `Resume (${thinkingPauseSeconds}s)` : 'Need 10s'}</span>
              </button>

              <button
                type="button"
                disabled={!isCallLive || panelistSpeaking || !pinnedQuestion}
                onClick={() => {
                  handleRepeatQuestion();
                  setMobileMoreOpen(false);
                }}
                className="h-12 px-3 rounded-xl border border-[#E4E4E7] bg-white text-[#18181B] text-xs font-semibold flex items-center gap-2 transition cursor-pointer disabled:opacity-40"
              >
                <RotateCcw className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>Repeat Question</span>
              </button>

              <button
                type="button"
                onClick={() => setIsCameraOn((prev) => !prev)}
                className={`h-12 px-3 rounded-xl border text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                  isCameraOn
                    ? 'bg-[#EEF2FF] border-[#C7D2FE] text-[#4F46E5]'
                    : 'bg-white border-[#E4E4E7] text-[#18181B]'
                }`}
              >
                {isCameraOn ? (
                  <Video className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                ) : (
                  <VideoOff className="w-4 h-4 shrink-0 text-[#E11D48]" strokeWidth={1.75} />
                )}
                <span>{isCameraOn ? 'Camera: On' : 'Camera: Off'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCaptions((prev) => !prev)}
                className={`h-12 px-3 rounded-xl border text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                  showCaptions
                    ? 'bg-[#18181B] border-[#18181B] text-white'
                    : 'bg-white border-[#E4E4E7] text-[#18181B]'
                }`}
              >
                <Subtitles className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>{showCaptions ? 'Captions: On' : 'Captions: Off'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  setActiveDrawer('chat');
                }}
                className="h-12 px-3 rounded-xl border border-[#E4E4E7] bg-white text-[#18181B] text-xs font-semibold flex items-center justify-between transition cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span>Transcript &amp; Type</span>
                </span>
                {transcript.length > 0 && (
                  <span className="font-mono text-[10px] bg-[#F4F4F5] px-1.5 py-0.5 rounded-full border border-[#E4E4E7]">
                    {transcript.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  setActiveDrawer('dossier');
                }}
                className="h-12 px-3 rounded-xl border border-[#E4E4E7] bg-white text-[#18181B] text-xs font-semibold flex items-center gap-2 transition cursor-pointer"
              >
                <FileText className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>Board Dossier</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMobileMoreOpen(false)}
              className="w-full h-11 rounded-xl bg-[#F4F4F5] text-[#18181B] text-xs font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Desktop Bottom Control Bar (Calm Single-Row Executive Dock) */}
      <footer className="hidden lg:flex min-h-20 px-4 lg:px-6 py-2 flex-wrap items-center justify-between gap-2 border-t border-[#E4E4E7] bg-white shrink-0 z-30">
        {/* Left: Board Label & Mic Input Mode Switcher */}
        <div className="flex items-center gap-2.5">
          <div className="hidden xl:flex items-center gap-2 text-xs">
            <span className="font-display font-bold text-[#18181B]">{profile.targetExam} Board</span>
          </div>

          <div className="hidden xl:block h-3.5 w-px bg-[#E4E4E7]" />

          {/* Mic Input Mode Pill: Auto VAD | Push-to-Talk */}
          <div
            role="group"
            aria-label="Microphone mode"
            className="flex items-center p-0.5 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] text-xs"
          >
            <button
              type="button"
              aria-pressed={micInputMode === 'auto'}
              onClick={() => handleChangeMicMode('auto')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5] ${
                micInputMode === 'auto'
                  ? 'bg-white text-[#18181B] font-semibold shadow-2xs'
                  : 'text-[#71717A] hover:text-[#18181B]'
              }`}
              title="Auto Voice Detection: speak hands-free, press Space when done"
            >
              <span>Auto</span>
            </button>
            <button
              type="button"
              aria-pressed={micInputMode === 'ptt'}
              onClick={() => handleChangeMicMode('ptt')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5] ${
                micInputMode === 'ptt'
                  ? 'bg-[#EEF2FF] text-[#4F46E5] font-semibold shadow-2xs'
                  : 'text-[#71717A] hover:text-[#18181B]'
              }`}
              title="Push-to-Talk (Noisy Room): hold Space or Hold to Speak while answering"
            >
              <Radio className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
              <span>PTT</span>
            </button>
          </div>
        </div>

        {/* Center Control Dock */}
        <div
          role="toolbar"
          aria-label="Interview room controls"
          className="flex flex-wrap items-center justify-center gap-2 mx-auto lg:mx-0"
        >
          {!isCallLive && status !== 'connecting' ? (
            status === 'error' && controller ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleReconnect}
                  className="bg-[#4F46E5] hover:bg-[#4338CA] text-white px-6 h-11 rounded-full text-sm font-semibold transition flex items-center gap-2 shadow-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5]"
                >
                  <RotateCcw className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                  <span>Reconnect Session</span>
                </button>
                <button
                  type="button"
                  onClick={endInterview}
                  className="bg-[#E11D48] hover:bg-[#BE123C] text-white px-4 h-11 rounded-full text-xs font-semibold flex items-center gap-2 shadow-sm transition cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>End Call</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={startInterview}
                className="bg-[#18181B] hover:bg-[#27272A] text-white px-6 h-11 rounded-full text-sm font-semibold transition flex items-center gap-2 shadow-[0_2px_0_#000] active:translate-y-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5]"
              >
                <Play className="w-4 h-4 fill-current text-white" strokeWidth={1.75} aria-hidden="true" />
                <span>Knock &amp; Enter Boardroom</span>
              </button>
            )
          ) : (
            <>
              {/* Mic Mute / Unmute */}
              <button
                type="button"
                aria-pressed={isMicMuted}
                aria-label={isMicMuted ? 'Unmute microphone' : 'Mute microphone'}
                onClick={toggleMic}
                className={`h-11 min-w-11 px-3.5 rounded-full border transition flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5] ${
                  isMicMuted
                    ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#E11D48] hover:bg-[#FFE4E6]'
                    : 'bg-white border-[#E4E4E7] text-[#18181B] hover:bg-[#F4F4F5]'
                }`}
                title={isMicMuted ? 'Unmute microphone' : 'Mute microphone'}
              >
                {isMicMuted ? (
                  <MicOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Mic className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>

              {/* Hero Turn Control: Interrupt (while panelist speaks) OR Hold-to-Speak / Done Speaking */}
              {isCallLive && panelistSpeaking ? (
                <button
                  type="button"
                  aria-label="Interrupt speaker"
                  onClick={handleBargeIn}
                  className="h-11 px-4 rounded-full border border-[#FECDD3] bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#9F1239] transition flex items-center gap-2 cursor-pointer text-xs font-semibold animate-fade-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D48]"
                  title="Interrupt current speaker immediately"
                >
                  <Hand className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Interrupt</span>
                </button>
              ) : isCallLive ? (
                micInputMode === 'ptt' && status === 'listening' ? (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      handlePttDown();
                    }}
                    onPointerUp={handlePttUp}
                    onPointerCancel={handlePttUp}
                    className={`h-11 px-4 rounded-full border transition flex items-center gap-2 cursor-pointer shadow-2xs text-xs font-semibold select-none touch-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5] ${
                      isPttActive
                        ? 'bg-[#0D9488] border-[#0D9488] text-white'
                        : 'bg-[#EEF2FF] hover:bg-[#E0E7FF] border-[#C7D2FE] text-[#4F46E5]'
                    }`}
                    title="Hold Space or hold this button while speaking; release to send"
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isPttActive ? 'bg-white animate-ping' : 'bg-[#4F46E5]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{isPttActive ? 'Speaking — Release to Send' : 'Hold to Speak'}</span>
                    <span
                      className={`hidden sm:inline px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold ${
                        isPttActive
                          ? 'bg-white/20 text-white border border-white/30'
                          : 'bg-white border border-[#C7D2FE] text-[#4F46E5]'
                      }`}
                    >
                      Space
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleDoneSpeaking}
                    className="h-11 px-4 rounded-full bg-[#EEF2FF] hover:bg-[#E0E7FF] border border-[#C7D2FE] text-[#4F46E5] transition flex items-center gap-2 cursor-pointer shadow-2xs text-xs font-semibold animate-fade-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5]"
                    title={
                      status === 'speaking'
                        ? 'Nudge panelist to continue (Shortcut: Space)'
                        : 'Signal to panelist that you are finished speaking (Shortcut: Space)'
                    }
                  >
                    <Check className="w-4 h-4 text-[#4F46E5]" strokeWidth={2.25} aria-hidden="true" />
                    <span>{status === 'speaking' ? 'Continue Panelist' : 'Done Speaking'}</span>
                    <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-white border border-[#C7D2FE] font-mono text-[10px] text-[#4F46E5] font-semibold">
                      Space
                    </span>
                  </button>
                )
              ) : null}

              {/* Thinking Pause ("Need 10s") */}
              {isCallLive && status === 'listening' && !panelistSpeaking && (
                <button
                  type="button"
                  aria-pressed={thinkingPauseSeconds > 0}
                  onClick={handleToggleThinkingPause}
                  className={`h-11 px-3.5 rounded-full border transition flex items-center gap-1.5 cursor-pointer text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5] ${
                    thinkingPauseSeconds > 0
                      ? 'bg-[#FEFCE8] border-[#FDE68A] text-[#92400E]'
                      : 'bg-white border-[#E4E4E7] text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#18181B]'
                  }`}
                  title={
                    thinkingPauseSeconds > 0
                      ? 'Resume mic immediately'
                      : 'Pause mic for 10 seconds to gather your thoughts'
                  }
                >
                  <PauseCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {thinkingPauseSeconds > 0 ? `Paused ${thinkingPauseSeconds}s` : 'Need 10s'}
                  </span>
                </button>
              )}

              {/* Repeat Question */}
              {isCallLive && !panelistSpeaking && Boolean(pinnedQuestion) && (
                <button
                  type="button"
                  onClick={handleRepeatQuestion}
                  className="h-11 px-3.5 rounded-full border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-[#52525B] hover:text-[#18181B] transition flex items-center gap-1.5 cursor-pointer text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5]"
                  title="Politely ask the panelist to repeat the current question"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="hidden sm:inline">Repeat</span>
                </button>
              )}

              {/* Camera On / Off */}
              <button
                type="button"
                aria-pressed={isCameraOn}
                aria-label={isCameraOn ? 'Turn off camera' : 'Turn on camera'}
                onClick={() => setIsCameraOn((prev) => !prev)}
                className={`h-11 min-w-11 px-3.5 rounded-full border transition flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5] ${
                  !isCameraOn
                    ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#E11D48] hover:bg-[#FFE4E6]'
                    : 'bg-white border-[#E4E4E7] text-[#18181B] hover:bg-[#F4F4F5]'
                }`}
                title={isCameraOn ? 'Turn off camera' : 'Turn on camera'}
              >
                {isCameraOn ? (
                  <Video className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <VideoOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>

              {/* End Call & View Scorecard */}
              <button
                type="button"
                aria-label="End Call"
                onClick={endInterview}
                className="bg-[#E11D48] hover:bg-[#BE123C] text-white px-4 h-11 rounded-full text-xs font-semibold flex items-center gap-2 shadow-sm transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D48]"
                title="Conclude interview and generate score report"
              >
                <PhoneOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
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
