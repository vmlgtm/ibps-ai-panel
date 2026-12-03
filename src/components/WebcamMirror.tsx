'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Camera, CameraOff, MicOff } from 'lucide-react';

interface WebcamMirrorProps {
  candidateName?: string;
  isInterviewActive?: boolean;
  isMicMuted?: boolean;
  candidateAudioLevel?: number;
  getCandidateAudioLevel?: () => number;
  isCameraOn?: boolean;
  onToggleCamera?: () => void;
  onSnapshotsChange?: (snapshots: string[]) => void;
  compact?: boolean;
  className?: string;
}

export function WebcamMirror({
  candidateName = 'Candidate',
  isInterviewActive = false,
  isMicMuted = false,
  candidateAudioLevel = 0,
  getCandidateAudioLevel,
  isCameraOn: externalCameraOn,
  onToggleCamera,
  onSnapshotsChange,
  compact = false,
  className,
}: WebcamMirrorProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const micDotRef = useRef<HTMLSpanElement | null>(null);
  const [internalCameraOn, setInternalCameraOn] = useState<boolean>(true);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [snapshots, setSnapshots] = useState<string[]>([]);

  const isCameraActive = externalCameraOn !== undefined ? externalCameraOn : internalCameraOn;

  const captureSnapshot = useCallback(() => {
    if (!videoRef.current || !isCameraActive) return;
    const video = videoRef.current;
    if (video.videoWidth === 0 || video.videoHeight === 0) return;

    try {
      const canvas = document.createElement('canvas');
      const maxDim = 320;
      const scale = Math.min(maxDim / video.videoWidth, maxDim / video.videoHeight, 1);
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Draw current video frame preserving natural portrait/landscape aspect ratio
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.7);

      setSnapshots((prev) => {
        const next = [...prev, dataUrl].slice(-3); // Keep up to 3 most recent snapshots
        onSnapshotsChange?.(next);
        return next;
      });
    } catch (err) {
      console.warn('Could not capture webcam snapshot:', err);
    }
  }, [isCameraActive, onSnapshotsChange]);

  // Handle webcam stream initialization and teardown
  useEffect(() => {
    let active = true;

    async function initWebcam() {
      if (!isCameraActive) {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
          streamRef.current = null;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = null;
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: 'user',
          },
          audio: false,
        });

        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setHasPermission(true);
      } catch (err) {
        console.warn('Webcam permission denied or unavailable:', err);
        if (active) {
          setHasPermission(false);
        }
      }
    }

    initWebcam();

    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [isCameraActive]);

  // Periodic capture when interview is active (every 40s)
  useEffect(() => {
    if (!isInterviewActive || !isCameraActive || hasPermission !== true) return;

    const initialTimer = setTimeout(() => {
      captureSnapshot();
    }, 5000);

    const interval = setInterval(() => {
      captureSnapshot();
    }, 40000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [isInterviewActive, isCameraActive, hasPermission, captureSnapshot]);

  // 60fps live mic indicator pulsing via ref (zero React re-render overhead)
  useEffect(() => {
    const dot = micDotRef.current;
    if (!dot) return;

    if (!isInterviewActive || isMicMuted || !getCandidateAudioLevel) {
      dot.style.transform = 'scale(1)';
      dot.style.opacity = '0.45';
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      dot.style.transform = 'scale(1)';
      dot.style.opacity = '0.85';
      return;
    }

    let rafId = 0;
    const tick = () => {
      const level = getCandidateAudioLevel();
      if (micDotRef.current) {
        micDotRef.current.style.transform = `scale(${(1 + Math.min(1.2, level * 2)).toFixed(3)})`;
        micDotRef.current.style.opacity = level > 0.05 ? '1' : '0.45';
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [getCandidateAudioLevel, isInterviewActive, isMicMuted]);

  const handleToggle = () => {
    if (onToggleCamera) {
      onToggleCamera();
    } else {
      setInternalCameraOn((prev) => !prev);
    }
  };

  const candidateInitials =
    candidateName
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'ME';

  return (
    <div
      className={`relative rounded-2xl overflow-hidden bg-[#F4F4F5] border border-[#E4E4E7] shadow-sm z-20 group ${
        className || 'w-48 md:w-64 aspect-video'
      }`}
    >
      {/* Live Video Feed or Daylight Initials Placeholder */}
      {isCameraActive && hasPermission !== false ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover transform -scale-x-100"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center bg-[#F4F4F5] text-[#52525B] select-none">
          <div className="w-12 h-12 rounded-2xl bg-white border border-[#E4E4E7] flex items-center justify-center text-sm font-display font-bold text-[#18181B] shadow-2xs">
            {candidateInitials}
          </div>
          <span className="text-[10px] text-[#71717A] mt-1.5 font-medium">
            {hasPermission === false ? 'Camera blocked' : 'Camera off'}
          </span>
        </div>
      )}

      {/* Top-Right: Snapshot & Camera Controls */}
      <div
        className={`absolute flex items-center gap-1.5 z-10 ${
          compact ? 'top-1.5 right-1.5' : 'top-2 right-2'
        }`}
      >
        {!compact && snapshots.length > 0 && (
          <div
            className="flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-white/90 sm:backdrop-blur-md text-[10px] font-mono text-[#18181B] border border-[#E4E4E7] shadow-2xs"
            title={`${snapshots.length} posture snapshots recorded`}
          >
            <Camera className="w-3 h-3 text-[#4F46E5]" strokeWidth={1.75} />
            <span>{snapshots.length}</span>
          </div>
        )}
        <button
          type="button"
          onClick={handleToggle}
          aria-label={isCameraActive ? 'Turn off camera' : 'Turn on camera'}
          className="opacity-95 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity p-1.5 rounded-lg bg-white/90 hover:bg-white sm:backdrop-blur-md text-[#52525B] hover:text-[#18181B] border border-[#E4E4E7] shadow-2xs cursor-pointer"
          title={isCameraActive ? 'Turn off camera' : 'Turn on camera'}
        >
          {isCameraActive ? (
            <Camera className="w-3.5 h-3.5" strokeWidth={1.75} />
          ) : (
            <CameraOff className="w-3.5 h-3.5 text-[#E11D48]" strokeWidth={1.75} />
          )}
        </button>
      </div>

      {/* Bottom-Left: Self-View Nameplate */}
      <div
        className={`absolute rounded-xl bg-white/90 sm:backdrop-blur-md border border-[#E4E4E7] flex items-center gap-1.5 z-10 shadow-2xs ${
          compact
            ? 'bottom-1.5 left-1.5 px-2 py-0.5 max-w-[calc(100%-12px)]'
            : 'bottom-2 left-2 px-2.5 py-1 max-w-[calc(100%-16px)]'
        }`}
      >
        {isMicMuted ? (
          <MicOff className="w-3 h-3 text-[#E11D48] shrink-0" strokeWidth={1.75} />
        ) : (
          <span
            ref={micDotRef}
            className="w-1.5 h-1.5 rounded-full bg-[#4F46E5] shrink-0 will-change-transform"
            style={{
              transform: `scale(${1 + Math.min(1.2, candidateAudioLevel * 2)})`,
              opacity: candidateAudioLevel > 0.05 ? 1 : 0.45,
            }}
          />
        )}
        <span
          className={`font-semibold text-[#18181B] truncate ${
            compact ? 'text-[10px]' : 'text-xs'
          }`}
        >
          {compact ? 'You' : `You · ${candidateName}`}
        </span>
      </div>
    </div>
  );
}
