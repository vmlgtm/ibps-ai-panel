'use client';

import React from 'react';
import Image from 'next/image';
import { PanelistConfig } from '@/lib/types';
import { LiveSessionStatus } from '@/lib/gemini-live-client';
import {
  ArrowRight,
  Volume2,
  CheckCircle2,
  Clock,
  Edit3,
  PenLine,
} from 'lucide-react';

export type PanelistCardVariant = 'spotlight' | 'filmstrip' | 'grid';

export interface PanelistCardProps {
  panelist: PanelistConfig;
  isActive: boolean;
  isSpeaking: boolean;
  audioLevel?: number; // 0 to 1
  onPassMic?: () => void;
  canPassMic?: boolean;
  variant?: PanelistCardVariant;
  status?: LiveSessionStatus;
  filmstripContextState?: string; // 'Up next' | 'Taking notes' | 'Completed turn' | 'Ready'
  questionsAsked?: number;
  questionQuota?: number;
  noteTakingHint?: string | null;
}

const PANEL_ROLE_DETAILS: Record<
  number,
  { title: string; subtitle: string; shortRole: string }
> = {
  1: {
    title: 'Chairman · Seat 1',
    subtitle: 'Retd. CMD, Public Sector Bank · Personal Profile & Career Motivation',
    shortRole: 'Chairman',
  },
  2: {
    title: 'RBI Nominee · Seat 2',
    subtitle: 'Banking Operations & Regulations · Monetary Policy & NPAs',
    shortRole: 'RBI Nominee',
  },
  3: {
    title: 'Academician · Seat 3',
    subtitle: 'Professor of Banking & Economics · Macroeconomics & Degree Linkages',
    shortRole: 'Economist',
  },
  4: {
    title: 'CGM (HR) · Seat 4',
    subtitle: 'Rural Banking Operations · Situational Judgment & Hindi Readiness',
    shortRole: 'CGM HR',
  },
};

const BAR_WEIGHTS = [0.35, 0.65, 0.9, 1.25, 0.75, 1.4, 1.1, 0.8, 1.3, 0.95, 0.6, 0.4];

export function PanelistCard({
  panelist,
  isActive,
  isSpeaking,
  audioLevel = 0,
  onPassMic,
  canPassMic = true,
  variant = 'grid',
  status = 'idle',
  filmstripContextState,
  questionsAsked = 0,
  questionQuota = 2,
  noteTakingHint = null,
}: PanelistCardProps) {
  const details = PANEL_ROLE_DETAILS[panelist.seat] || {
    title: `Panelist · Seat ${panelist.seat}`,
    subtitle: panelist.roleFocus,
    shortRole: panelist.shortRole || `Seat ${panelist.seat}`,
  };

  const quota = Math.max(1, questionQuota);
  const asked = Math.max(0, questionsAsked);

  const renderProgressDots = (dotSize = 'w-1.5 h-1.5') => (
    <div
      className="flex items-center gap-1 shrink-0"
      title={`Questions: ${asked}/${quota}`}
    >
      {Array.from({ length: quota }).map((_, i) => (
        <span
          key={i}
          className={`rounded-full transition-all duration-200 ${dotSize}`}
          style={{
            backgroundColor: i < asked ? panelist.accentColor : '#E4E4E7',
          }}
        />
      ))}
    </div>
  );

  // Determine Spotlight contextual status text
  let statusText = 'Ready · Click Knock & Enter Boardroom below';
  let dotColor = 'bg-[#A1A1AA]';
  let dotPulse = false;

  if (status === 'connecting') {
    statusText = 'Connecting to board session...';
    dotColor = 'bg-[#D97706]';
    dotPulse = true;
  } else if (status === 'switching') {
    statusText = 'Passing mic to next member...';
    dotColor = 'bg-[#4F46E5]';
    dotPulse = true;
  } else if (isSpeaking) {
    statusText = 'Speaking...';
    dotColor = 'bg-[#0D9488]';
    dotPulse = true;
  } else if (isActive && status === 'speaking') {
    statusText = 'Listening / preparing reply...';
    dotColor = 'bg-[#D97706]';
    dotPulse = true;
  } else if (isActive && (status === 'connected' || status === 'listening')) {
    statusText = 'Your turn — speak freely, press Space when done';
    dotColor = 'bg-[#4F46E5]';
    dotPulse = true;
  } else if (status === 'completed') {
    statusText = 'Interview concluded';
    dotColor = 'bg-[#71717A]';
    dotPulse = false;
  }

  // ---------------------------------------------------------------------------
  // 1. FILMSTRIP VARIANT (Compact horizontal participant card on the right)
  // ---------------------------------------------------------------------------
  if (variant === 'filmstrip') {
    const contextLabel = filmstripContextState || (isActive ? 'Speaking' : 'Taking notes');

    return (
      <div
        className="relative rounded-2xl bg-white hover:bg-[#FAFAFA] border p-3 flex items-center justify-between transition-all duration-200 group overflow-hidden select-none flex-1 min-h-[105px] shadow-2xs"
        style={{
          borderColor: isActive ? panelist.accentColor : '#E4E4E7',
          boxShadow: isActive ? `0 0 0 2px ${panelist.accentColor}22` : undefined,
        }}
      >
        {/* Left Side: Portrait Avatar & Details */}
        <div className="flex items-center gap-3 min-w-0 pr-2">
          <div className="relative shrink-0">
            <div
              className="w-12 h-12 rounded-xl overflow-hidden border-2 shadow-2xs"
              style={{
                backgroundColor: panelist.tileBg,
                borderColor: isActive ? panelist.accentColor : panelist.tileBorder,
              }}
            >
              <Image
                src={panelist.avatarSrc}
                alt={panelist.name}
                width={64}
                height={64}
                className="w-full h-full object-cover"
              />
            </div>
            <span className="absolute -bottom-1 -right-1 px-1.5 py-0.2 rounded-full bg-white border border-[#E4E4E7] font-mono text-[9px] font-semibold text-[#52525B] shadow-2xs">
              S{panelist.seat}
            </span>
          </div>

          {/* Text block */}
          <div className="flex flex-col min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1.5">
              <span className="font-display font-semibold text-[14px] text-[#18181B] truncate">
                {panelist.name}
              </span>
              {renderProgressDots('w-1.5 h-1.5')}
            </div>
            <span className="text-[11px] font-medium truncate" style={{ color: panelist.accentColor }}>
              {details.shortRole}
            </span>

            {/* Context state pill or Live Note-Taking micro-reaction */}
            <div className="h-6 flex items-center mt-1">
              {!isActive && noteTakingHint ? (
                <div className="text-[11px] text-[#065F46] bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 rounded-full flex items-center gap-1.5 transition-all duration-300">
                  <PenLine className="w-3 h-3 text-[#0D9488] animate-pulse shrink-0" />
                  <span className="truncate max-w-[150px] text-[10px] font-medium">{noteTakingHint}</span>
                </div>
              ) : contextLabel === 'Completed turn' ? (
                <div className="flex items-center gap-1 text-[10px] text-[#0D9488] font-semibold">
                  <CheckCircle2 className="w-3 h-3 text-[#0D9488]" />
                  <span>Completed turn</span>
                </div>
              ) : contextLabel === 'Up next' ? (
                <div className="flex items-center gap-1 text-[10px] text-[#4F46E5] font-semibold">
                  <Clock className="w-3 h-3 text-[#4F46E5]" />
                  <span>Up next</span>
                </div>
              ) : contextLabel === 'Speaking' ? (
                <div className="flex items-center gap-1 text-[10px] text-[#0D9488] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488] animate-ping" />
                  <span>Speaking</span>
                </div>
              ) : (
                <div className="flex items-center gap-1 text-[10px] text-[#71717A]">
                  <Edit3 className="w-2.5 h-2.5 text-[#71717A]" />
                  <span>{contextLabel}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Side: Pass Mic Button on hover */}
        {canPassMic && (
          <div className="shrink-0 flex items-center">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPassMic?.();
              }}
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity px-2.5 py-1.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap"
              title={`Pass mic to ${panelist.name}`}
            >
              <span>Pass Mic</span>
              <ArrowRight className="w-3 h-3" strokeWidth={1.75} />
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 2. SPOTLIGHT VARIANT (Main Active Speaker Stage)
  // ---------------------------------------------------------------------------
  if (variant === 'spotlight') {
    return (
      <div
        className="relative rounded-2xl border-2 flex flex-col items-center justify-center overflow-hidden w-full h-full group select-none shadow-sm transition-colors duration-300"
        style={{
          backgroundColor: panelist.tileBg,
          borderColor: isActive ? panelist.accentColor : panelist.tileBorder,
        }}
      >
        {/* Soft editorial radial highlight */}
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-500 flex items-center justify-center overflow-hidden"
          style={{ opacity: isActive ? 0.45 : 0.2 }}
        >
          <div
            className="w-[460px] h-[460px] rounded-full blur-3xl"
            style={{
              background: `radial-gradient(circle, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0) 70%)`,
            }}
          />
        </div>

        {/* Top-Right: Pass Mic & State Pill */}
        <div className="absolute top-4 right-4 flex items-center gap-2 z-20">
          {canPassMic && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPassMic?.();
              }}
              className="opacity-90 group-hover:opacity-100 focus:opacity-100 transition-opacity px-3 py-1.5 rounded-xl bg-white/95 hover:bg-white text-xs font-semibold text-[#18181B] border border-[#E4E4E7] flex items-center gap-1.5 shadow-xs cursor-pointer backdrop-blur-sm"
              title="Pass microphone to next member"
            >
              <span>Next Member</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#52525B]" strokeWidth={1.75} />
            </button>
          )}

          {/* Active Audio State Pill */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/95 backdrop-blur-md border border-[#E4E4E7] shadow-xs text-xs text-[#18181B]">
            <span
              className={`w-2 h-2 rounded-full ${isSpeaking ? 'animate-pulse' : ''}`}
              style={{
                backgroundColor: isSpeaking ? '#0D9488' : panelist.accentColor,
              }}
            />
            <span className="font-mono text-[11px] font-medium text-[#52525B]">
              {isSpeaking ? 'Speaking' : 'Active Speaker'}
            </span>
          </div>
        </div>

        {/* Center: Illustrated Portrait (w-32 h-32) + Concentric Voice Rings */}
        <div className="relative flex flex-col items-center justify-center z-10 my-auto">
          <div className="relative flex items-center justify-center">
            {isSpeaking && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <span
                  className="absolute rounded-3xl border-2 transition-transform duration-75"
                  style={{
                    borderColor: panelist.accentColor,
                    width: `${142 + Math.min(80, audioLevel * 120)}px`,
                    height: `${142 + Math.min(80, audioLevel * 120)}px`,
                    opacity: Math.max(0.25, Math.min(0.85, audioLevel * 1.4)),
                  }}
                />
                <span
                  className="absolute rounded-3xl border-2 transition-transform duration-75"
                  style={{
                    borderColor: panelist.accentColor,
                    width: `${176 + Math.min(100, audioLevel * 150)}px`,
                    height: `${176 + Math.min(100, audioLevel * 150)}px`,
                    opacity: Math.max(0.12, Math.min(0.55, audioLevel * 0.8)),
                  }}
                />
              </div>
            )}

            {isActive && !isSpeaking && (
              <span
                className="absolute w-40 h-40 rounded-3xl border-2 animate-pulse pointer-events-none opacity-35"
                style={{ borderColor: panelist.accentColor }}
              />
            )}

            <div
              className="w-32 h-32 rounded-3xl overflow-hidden border-2 shadow-md select-none bg-white transition-colors z-10"
              style={{
                borderColor: isActive ? panelist.accentColor : panelist.tileBorder,
              }}
            >
              <Image
                src={panelist.avatarSrc}
                alt={panelist.name}
                width={160}
                height={160}
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* 12-Bar Reactive Audio Frequency Visualizer */}
          <div className="flex items-end justify-center gap-1.5 h-8 px-4 py-1 mt-5 rounded-full bg-white/95 backdrop-blur-md border border-[#E4E4E7] shadow-xs">
            {BAR_WEIGHTS.map((weight, i) => {
              const scale = isSpeaking
                ? Math.max(0.15, Math.min(1.0, 0.15 + audioLevel * weight * 0.85))
                : 0.15;
              return (
                <span
                  key={i}
                  className="w-1 h-6 rounded-full origin-bottom transition-transform duration-150 ease-out will-change-transform"
                  style={{
                    backgroundColor: isSpeaking ? panelist.accentColor : '#D4D4D8',
                    transform: `scaleY(${scale})`,
                    opacity: isSpeaking ? 0.95 : 0.65,
                  }}
                />
              );
            })}
          </div>

          {/* Reserved Fixed-Height Slot for Status Pill (h-9, Zero Layout Shift) */}
          <div className="h-9 mt-3 flex items-center justify-center">
            <div className="flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/95 backdrop-blur-md border border-[#E4E4E7] text-xs font-medium text-[#18181B] shadow-2xs transition-all duration-300">
              <span
                className={`w-1.5 h-1.5 rounded-full ${dotColor} ${
                  dotPulse ? 'animate-pulse' : ''
                }`}
              />
              <span>{statusText}</span>
            </div>
          </div>
        </div>

        {/* Bottom-Left Nameplate: Full Name, Title, and Role Description */}
        <div className="absolute bottom-4 left-4 max-w-[calc(100%-32px)] z-20 pointer-events-auto">
          <div className="px-4 py-2.5 rounded-2xl bg-white/95 backdrop-blur-md border border-[#E4E4E7] flex flex-col gap-0.5 shadow-sm">
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-base text-[#18181B] truncate">
                {panelist.name}
              </span>
              <span className="text-[#A1A1AA] text-xs">·</span>
              <span className="text-xs font-semibold" style={{ color: panelist.accentColor }}>
                {details.title}
              </span>
              <div className="ml-2 pl-2 border-l border-[#E4E4E7] flex items-center gap-1.5">
                <span className="text-[10px] uppercase font-mono text-[#71717A] tracking-wider">
                  Q:
                </span>
                {renderProgressDots('w-2 h-2')}
              </div>
            </div>
            <span className="text-[11px] text-[#52525B] truncate max-w-lg">
              {details.subtitle}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 3. GRID VARIANT (Standard 2x2 grid tile)
  // ---------------------------------------------------------------------------
  return (
    <div
      className="relative rounded-2xl border-2 flex flex-col items-center justify-center overflow-hidden transition-all duration-300 w-full h-full group shadow-2xs"
      style={{
        backgroundColor: panelist.tileBg,
        borderColor: isActive ? panelist.accentColor : panelist.tileBorder,
      }}
    >
      {/* Top-Left: Note-Taking Hint if present */}
      {!isActive && noteTakingHint && (
        <div className="absolute top-3 left-3 text-[11px] text-[#065F46] bg-white/95 backdrop-blur-md border border-[#A7F3D0] px-2.5 py-1 rounded-full flex items-center gap-1.5 animate-fade-in z-20 shadow-xs">
          <PenLine className="w-3 h-3 text-[#0D9488] animate-pulse shrink-0" />
          <span className="truncate max-w-[140px] text-[10px] font-medium">{noteTakingHint}</span>
        </div>
      )}

      {/* Top-Right: Audio Indicator / Pass Mic Button */}
      <div className="absolute top-3 right-3 flex items-center gap-2 z-20">
        {canPassMic && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPassMic?.();
            }}
            className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity px-2.5 py-1 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-[11px] font-semibold text-white flex items-center gap-1 shadow-xs cursor-pointer"
            title={`Pass mic to ${panelist.name}`}
          >
            <span>{isActive ? 'Next Seat' : 'Pass Mic'}</span>
            <ArrowRight className="w-3 h-3" strokeWidth={1.75} />
          </button>
        )}

        {/* Audio Level Pill */}
        {isActive ? (
          isSpeaking ? (
            <div
              className="flex items-end gap-0.5 h-6 px-2 py-1 rounded-lg bg-white/95 backdrop-blur-md border border-[#E4E4E7] shadow-xs"
              title="Speaking"
            >
              {[0.6, 1.2, 0.8].map((factor, i) => {
                const scale = Math.max(0.25, Math.min(1.0, 0.25 + audioLevel * factor * 0.75));
                return (
                  <span
                    key={i}
                    className="w-1 h-3.5 rounded-full origin-bottom transition-transform duration-150 ease-out will-change-transform"
                    style={{
                      backgroundColor: panelist.accentColor,
                      transform: `scaleY(${scale})`,
                    }}
                  />
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/95 backdrop-blur-md border border-[#E4E4E7] text-[11px] text-[#52525B]">
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: panelist.accentColor }}
              />
              <Volume2 className="w-3.5 h-3.5 text-[#52525B]" strokeWidth={1.75} />
            </div>
          )
        ) : null}
      </div>

      {/* Center of Tile: Portrait Avatar & Concentric Audio Ripple Rings */}
      <div className="relative flex items-center justify-center">
        {isActive && isSpeaking && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span
              className="absolute rounded-2xl border-2 transition-transform duration-75"
              style={{
                borderColor: panelist.accentColor,
                width: `${88 + Math.min(60, audioLevel * 90)}px`,
                height: `${88 + Math.min(60, audioLevel * 90)}px`,
                opacity: Math.max(0.2, Math.min(0.85, audioLevel * 1.2)),
              }}
            />
            <span
              className="absolute rounded-2xl border-2 transition-transform duration-75"
              style={{
                borderColor: panelist.accentColor,
                width: `${114 + Math.min(80, audioLevel * 120)}px`,
                height: `${114 + Math.min(80, audioLevel * 120)}px`,
                opacity: Math.max(0.1, Math.min(0.55, audioLevel * 0.8)),
              }}
            />
          </div>
        )}

        <div
          className="w-20 h-20 md:w-24 md:h-24 rounded-2xl overflow-hidden border-2 shadow-sm z-10 select-none bg-white transition-colors"
          style={{
            borderColor: isActive ? panelist.accentColor : panelist.tileBorder,
          }}
        >
          <Image
            src={panelist.avatarSrc}
            alt={panelist.name}
            width={112}
            height={112}
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {/* Bottom-Left: Nameplate */}
      <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-xl bg-white/95 backdrop-blur-md border border-[#E4E4E7] flex items-center justify-between gap-3 max-w-[calc(100%-24px)] pointer-events-auto z-20 shadow-xs">
        <div className="flex flex-col min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display font-bold text-[13px] text-[#18181B] truncate">
              {panelist.name}
            </span>
            {renderProgressDots('w-1.5 h-1.5')}
          </div>
          <span className="text-[11px] font-medium truncate" style={{ color: panelist.accentColor }}>
            {details.shortRole} · Seat {panelist.seat}
          </span>
        </div>
      </div>
    </div>
  );
}
