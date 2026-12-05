'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Headphones,
  MessageSquareQuote,
  Pause,
  Play,
  ShieldAlert,
  Volume2,
} from 'lucide-react';

interface AudioCue {
  id: number;
  speaker: string;
  role: string;
  accentColor: string;
  startSec: number;
  endSec: number;
  text: string;
}

const SAMPLE_AUDIO_DURATION_SEC = 43;

const AUDIO_CUES: AudioCue[] = [
  {
    id: 0,
    speaker: 'Shri R.K. Deshmukh',
    role: 'Chairman · Seat 1',
    accentColor: '#4F46E5',
    startSec: 0,
    endSec: 8.2,
    text: 'Namaste Rohan. You graduated in Computer Science, yet you chose Public Sector Banking over software. Why banking?',
  },
  {
    id: 1,
    speaker: 'Rohan Kulkarni',
    role: 'Sample Candidate',
    accentColor: '#52525B',
    startSec: 8.2,
    endSec: 18.0,
    text: 'Namaste Sir. In software I built internal tools, but as a Probationary Officer I can directly drive credit inclusion and MSME growth in tier-two towns.',
  },
  {
    id: 2,
    speaker: 'Shri R.K. Deshmukh',
    role: 'Handoff · Seat 1 → 2',
    accentColor: '#4F46E5',
    startSec: 18.0,
    endSec: 23.1,
    text: 'Very well. Shri Narayanan, please take the technical banking round.',
  },
  {
    id: 3,
    speaker: 'Shri S. Narayanan',
    role: 'RBI Nominee · Seat 2',
    accentColor: '#0D9488',
    startSec: 23.1,
    endSec: 32.7,
    text: 'Thank you Chairman. Rohan, after the December MPC, what is the current Repo Rate, and how does a hike affect bank Net Interest Margins?',
  },
  {
    id: 4,
    speaker: 'Rohan Kulkarni',
    role: 'Sample Candidate',
    accentColor: '#52525B',
    startSec: 32.7,
    endSec: 43.0,
    text: 'Sir, the Repo Rate is 6.00%. A hike lifts EBLR loan yields immediately while deposit repricing lags, supporting near-term NIMs.',
  },
];

const SAMPLE_CATEGORIES = [
  {
    label: 'Banking & economic awareness',
    sub: 'RBI Nominee & Economist',
    score: 24,
    max: 30,
    barColor: 'bg-[#0D9488]',
    textColor: 'text-[#065F46]',
    note: 'Accurately stated 6.00% Repo Rate, EBLR transmission lag, and PSL 40% target.',
  },
  {
    label: 'Profile & career conviction',
    sub: 'Chairman DAF round',
    score: 21,
    max: 25,
    barColor: 'bg-[#0D9488]',
    textColor: 'text-[#065F46]',
    note: 'Clear Computer Science to PSU banking rationale without sounding scripted.',
  },
  {
    label: 'Situational officer qualities',
    sub: 'CGM HR branch crisis',
    score: 16,
    max: 20,
    barColor: 'bg-[#0D9488]',
    textColor: 'text-[#065F46]',
    note: 'Calm de-escalation of an agitated KCC borrower; add specific RBI Ombudsman timelines.',
  },
  {
    label: 'Honesty & anti-bluff integrity',
    sub: 'Unknown figures check',
    score: 12,
    max: 15,
    barColor: 'bg-[#0D9488]',
    textColor: 'text-[#065F46]',
    note: 'Politely declined to guess exact CRR revision date instead of bluffing.',
  },
  {
    label: 'Communication & composure',
    sub: 'Pacing & clarity',
    score: 8,
    max: 10,
    barColor: 'bg-[#0D9488]',
    textColor: 'text-[#065F46]',
    note: 'Steady 48-second answers; trim occasional "actually" filler words.',
  },
];

const SAMPLE_QUESTIONS = [
  {
    askedBy: 'Shri R.K. Deshmukh (Chairman)',
    question:
      'You have a B.Tech in Computer Science from Pune. Why leave private tech for a public sector bank branch?',
    candidateAnswer:
      'Sir, tech taught me structured problem-solving, but as a Probationary Officer I can apply digital underwriting and financial literacy directly to MSMEs and tier-2 customers.',
    scoreOutOf10: 8.5,
    critique:
      'Strong personal motivation and concrete link between technical background and MSME credit appraisal.',
    idealModelAnswer:
      'Keep linking CS skills to risk analytics, cyber-fraud prevention, and faster credit turnaround while reiterating readiness for rural postings.',
  },
  {
    askedBy: 'Shri S. Narayanan (RBI Nominee)',
    question:
      'What is the current RBI Repo Rate after the December 2026 MPC, and how does it affect Net Interest Margins?',
    candidateAnswer:
      'Sir, the Repo Rate is 6.00%. Since EBLR loans reprice immediately while term deposits reprice with a lag, near-term NIMs expand slightly before normalizing.',
    scoreOutOf10: 8.0,
    critique:
      'Factually accurate on 6.00% Repo and EBLR lag; mention SDF (5.75%) and CASA ratio impact to make it a 9/10 answer.',
    idealModelAnswer:
      'State Repo 6.00% (calibrated tightening), explain EBLR transmission on asset yields vs. lagged deposit repricing, and note high-CASA banks defend NIMs best.',
  },
];

/**
 * Placeholder tester quotes — replace these items with real beta tester quotes later.
 */
const TESTER_QUOTES_PLACEHOLDERS = [
  {
    slot: 'Tester quote #1',
    quote:
      '[Placeholder] Add early IBPS/SBI PO aspirant feedback here — e.g. how realistic the Chairman cross-questioning felt.',
    author: 'Aspirant Name · Target Exam',
    location: 'City, State',
  },
  {
    slot: 'Tester quote #2',
    quote:
      '[Placeholder] Add feedback on the 100-mark scorecard, anti-bluff alerts, or Hindi rural scenario practice.',
    author: 'Aspirant Name · Target Exam',
    location: 'City, State',
  },
  {
    slot: 'Tester quote #3',
    quote:
      '[Placeholder] Add feedback on score improvement across multiple mock boards.',
    author: 'Aspirant Name · Target Exam',
    location: 'City, State',
  },
];

function formatAudioTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function PanelAudioSampleSection() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(SAMPLE_AUDIO_DURATION_SEC);
  const [audioError, setAudioError] = useState<string | null>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime || 0);
    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    const onPause = () => setIsPlaying(false);
    const onPlay = () => setIsPlaying(true);

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('play', onPlay);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('play', onPlay);
    };
  }, []);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    setAudioError(null);
    if (isPlaying) {
      audio.pause();
      return;
    }
    try {
      await audio.play();
    } catch {
      setAudioError('Could not play audio preview in this browser.');
      setIsPlaying(false);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    setCurrentTime(nextTime);
    if (audioRef.current && Number.isFinite(nextTime)) {
      audioRef.current.currentTime = nextTime;
    }
  };

  const activeCue =
    AUDIO_CUES.find((cue) => currentTime >= cue.startSec && currentTime < cue.endSec) ||
    AUDIO_CUES[0];
  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <section
      aria-label="Panel audio sample"
      className="max-w-3xl mx-auto pt-4 space-y-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <Headphones className="w-4 h-4 text-[#4F46E5]" strokeWidth={1.75} />
          <h2 className="font-display font-bold text-base sm:text-lg text-[#18181B]">
            Hear a 43-second Panel Exchange
          </h2>
        </div>
        <span className="text-[11px] font-mono text-[#71717A]">
          Seat 1 (Chairman) &rarr; Seat 2 (RBI Nominee)
        </span>
      </div>

      <div className="rounded-2xl border border-[#E4E4E7] bg-white p-4 sm:p-5 shadow-2xs space-y-4">
        <audio ref={audioRef} src="/audio/panel-sample.mp3" preload="metadata" />

        {/* Player Controls Row */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => void togglePlay()}
            aria-label={isPlaying ? 'Pause panel audio sample' : 'Play panel audio sample'}
            className="w-11 h-11 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white flex items-center justify-center shrink-0 shadow-[0_2px_0_#000] active:translate-y-0.5 transition cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" strokeWidth={2} />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={2} />
            )}
          </button>

          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#18181B] truncate flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-[#4F46E5] shrink-0" strokeWidth={1.75} />
                <span className="truncate">
                  {isPlaying ? `Speaking: ${activeCue.speaker}` : 'Play Sample Board Excerpt'}
                </span>
              </span>
              <span className="font-mono text-[11px] text-[#52525B] tabular-nums shrink-0">
                {formatAudioTime(currentTime)} / {formatAudioTime(duration)}
              </span>
            </div>

            <div className="relative flex items-center">
              <div className="w-full h-2 rounded-full bg-[#F4F4F5] overflow-hidden">
                <div
                  className="h-full bg-[#4F46E5] transition-all duration-150"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={duration}
                step={0.1}
                value={currentTime}
                onChange={handleSeek}
                aria-label="Seek audio sample"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
          </div>
        </div>

        {audioError && (
          <p className="text-[11px] text-rose-600" role="alert">
            {audioError}
          </p>
        )}

        {/* Synced Live Caption Snippet */}
        <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-3 sm:p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span
              className="text-[11px] font-semibold"
              style={{ color: activeCue.accentColor }}
            >
              {activeCue.speaker} · {activeCue.role}
            </span>
            <span className="text-[10px] font-mono text-[#71717A] tabular-nums">
              {formatAudioTime(activeCue.startSec)}–{formatAudioTime(activeCue.endSec)}
            </span>
          </div>
          <p className="text-xs text-[#18181B] leading-relaxed">
            &ldquo;{activeCue.text}&rdquo;
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#71717A]">
          <span>
            Preview clip — live sessions stream real-time Gemini Live Indian English voices.
          </span>
          <Link
            href="/room?seat=1"
            className="font-semibold text-[#4F46E5] hover:underline inline-flex items-center gap-1 shrink-0"
          >
            <span>Try 1-panelist free</span>
            <ArrowRight className="w-3 h-3" strokeWidth={2} />
          </Link>
        </div>
      </div>
    </section>
  );
}

export function SampleScorecardSection() {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(0);

  return (
    <section
      aria-label="Sample 100-mark scorecard"
      className="max-w-3xl mx-auto pt-4 space-y-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="font-display font-bold text-base sm:text-lg text-[#18181B]">
            Sample 100-Mark Scorecard
          </h2>
          <p className="text-xs text-[#52525B]">
            See the exact IBPS / SBI PO debrief you receive after an interview.
          </p>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-[#EEF2FF] border border-[#C7D2FE] text-[10px] font-mono font-semibold text-[#4F46E5]">
          Sample Candidate · Demo
        </span>
      </div>

      <div className="rounded-2xl border border-[#E4E4E7] bg-white p-4 sm:p-6 shadow-2xs space-y-5">
        {/* Sample Candidate Header + Total Score */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#F4F4F5]">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display font-bold text-lg sm:text-xl text-[#18181B]">
                Rohan Kulkarni
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] text-[11px] font-semibold">
                <CheckCircle2 className="w-3 h-3 text-[#0D9488]" strokeWidth={2} />
                <span>Selected (High Merit)</span>
              </span>
            </div>
            <p className="text-xs text-[#52525B]">
              IBPS PO · B.Tech in Computer Science · Pune, Maharashtra · Bank of Baroda
            </p>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-4 p-3 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] shrink-0">
            <div>
              <span className="text-[10px] uppercase font-mono tracking-wider text-[#71717A] block">
                Total Score
              </span>
              <div className="flex items-baseline gap-1">
                <span className="font-display font-bold text-3xl text-[#065F46] tabular-nums">
                  81
                </span>
                <span className="text-xs font-mono text-[#71717A]">/100</span>
              </div>
            </div>
            <div className="border-l border-[#E4E4E7] pl-3 text-right">
              <span className="text-[10px] uppercase font-mono tracking-wider text-[#71717A] block">
                80:20 Weight
              </span>
              <span className="font-mono font-semibold text-sm text-[#18181B] tabular-nums">
                16.20 <span className="text-xs text-[#71717A] font-normal">/ 20</span>
              </span>
            </div>
          </div>
        </div>

        {/* 5-Category Rubric Bars */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {SAMPLE_CATEGORIES.map((cat) => {
            const pct = Math.round((cat.score / cat.max) * 100);
            return (
              <div
                key={cat.label}
                className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-3 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#18181B] truncate">{cat.label}</div>
                    <div className="text-[11px] text-[#71717A] truncate">{cat.sub}</div>
                  </div>
                  <div className="font-mono font-semibold shrink-0 tabular-nums">
                    <span className={cat.textColor}>{cat.score}</span>
                    <span className="text-[#71717A] font-normal">/{cat.max}</span>
                  </div>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E4E4E7] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${cat.barColor}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-[11px] text-[#52525B] leading-relaxed">{cat.note}</p>
              </div>
            );
          })}

          <div className="rounded-xl border border-[#FDE68A] bg-[#FEFCE8]/70 p-3 space-y-1.5 flex flex-col justify-between">
            <div className="flex items-start gap-2 text-xs">
              <ShieldAlert className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" strokeWidth={1.75} />
              <div className="space-y-1">
                <div className="font-semibold text-[#78350F]">Anti-Bluff Verification</div>
                <p className="text-[11px] text-[#92400E] leading-relaxed">
                  Every factual claim is checked against current RBI MPC rates &amp; banking norms so you catch guesswork before the real board does.
                </p>
              </div>
            </div>
            <Link
              href="/room?seat=1"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#92400E] hover:underline pt-1"
            >
              <span>Try a free 1-panelist interview</span>
              <ArrowRight className="w-3 h-3" strokeWidth={2} />
            </Link>
          </div>
        </div>

        {/* Question-by-Question Debrief Preview */}
        <div className="space-y-2 pt-1">
          <div className="text-xs font-semibold text-[#18181B]">
            Sample Question-by-Question Debrief
          </div>
          <div className="space-y-2">
            {SAMPLE_QUESTIONS.map((q, idx) => {
              const isOpen = expandedIdx === idx;
              return (
                <div
                  key={q.question}
                  className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedIdx(isOpen ? null : idx)}
                    className="w-full p-3 flex items-start justify-between gap-2 text-left hover:bg-[#F4F4F5]/70 transition-colors cursor-pointer"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <span className="text-[10px] font-mono text-[#71717A] block">
                        {q.askedBy}
                      </span>
                      <span className="text-xs font-semibold text-[#18181B] leading-snug block">
                        {q.question}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2 py-0.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] text-[11px] font-mono font-semibold tabular-nums">
                        {q.scoreOutOf10}/10
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-[#71717A]" strokeWidth={1.75} />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#71717A]" strokeWidth={1.75} />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-3 pb-3 pt-2 border-t border-[#E4E4E7] bg-white space-y-2 text-xs">
                      <div>
                        <span className="text-[10px] font-mono uppercase text-[#71717A] block">
                          Candidate response
                        </span>
                        <p className="text-[#3F3F46] italic leading-relaxed">
                          &ldquo;{q.candidateAnswer}&rdquo;
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] font-mono uppercase text-[#71717A] block">
                          Panel critique
                        </span>
                        <p className="text-[#52525B] leading-relaxed">{q.critique}</p>
                      </div>
                      <div className="rounded-lg border-l-2 border-[#0D9488] bg-[#ECFDF5]/60 px-2.5 py-2">
                        <span className="text-[10px] font-mono uppercase text-[#065F46] block">
                          Ideal model answer
                        </span>
                        <p className="text-[#18181B] leading-relaxed">{q.idealModelAnswer}</p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

export function TesterQuotesPlaceholderSection() {
  return (
    <section
      aria-label="What testers say"
      className="max-w-3xl mx-auto pt-4 space-y-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquareQuote className="w-4 h-4 text-[#4F46E5]" strokeWidth={1.75} />
          <h2 className="font-display font-bold text-base sm:text-lg text-[#18181B]">
            What testers say
          </h2>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-[#F4F4F5] border border-[#E4E4E7] text-[10px] font-mono text-[#71717A]">
          Early Tester Block · Ready for Quotes
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        {TESTER_QUOTES_PLACEHOLDERS.map((item) => (
          <div
            key={item.slot}
            className="rounded-xl border border-dashed border-[#D4D4D8] bg-[#FAFAFA] p-4 flex flex-col justify-between gap-3"
          >
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#71717A] block">
                {item.slot}
              </span>
              <p className="text-[#52525B] leading-relaxed italic">{item.quote}</p>
            </div>
            <div className="pt-2 border-t border-[#E4E4E7] text-[11px]">
              <div className="font-semibold text-[#18181B]">{item.author}</div>
              <div className="text-[#71717A]">{item.location}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
