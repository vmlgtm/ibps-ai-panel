'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';

interface InAppBrowserBannerProps {
  context?: 'auth' | 'general';
}

function detectInAppBrowser(userAgent: string): string | null {
  if (!userAgent) return null;
  if (/WhatsApp/i.test(userAgent)) return 'WhatsApp';
  if (/Telegram/i.test(userAgent)) return 'Telegram';
  if (/Instagram/i.test(userAgent)) return 'Instagram';
  if (/FBAN|FBAV|FB_IAB/i.test(userAgent)) return 'Facebook';
  if (/LinkedInApp/i.test(userAgent)) return 'LinkedIn';
  if (/Snapchat|Line\/|Twitter|; wv\)/i.test(userAgent)) return 'an in-app browser';
  return null;
}

export function InAppBrowserBanner({ context = 'general' }: InAppBrowserBannerProps) {
  const [appName, setAppName] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    const detected = detectInAppBrowser(navigator.userAgent || '');
    queueMicrotask(() => {
      setAppName(detected);
    });
  }, []);

  if (!appName || dismissed) return null;

  const handleCopyLink = async () => {
    if (typeof window === 'undefined' || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures inside restricted WebViews
    }
  };

  return (
    <div
      role="region"
      aria-label="In-app browser notice"
      className="bg-[#FEFCE8] border-b border-[#FDE68A] text-[#92400E] px-3 sm:px-4 py-2.5 text-xs z-40 shrink-0"
    >
      <div className="max-w-4xl mx-auto flex items-start sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <ExternalLink className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5 sm:mt-0" strokeWidth={1.75} />
          <p className="leading-relaxed">
            {context === 'auth' ? (
              <>
                Google Sign-In is blocked inside <strong>{appName}</strong>. Tap the menu (⋮ / Share)
                and select <strong>Open in Chrome / Safari</strong>.
              </>
            ) : (
              <>
                Microphone and Google Sign-In may not work inside <strong>{appName}</strong>. Open in{' '}
                <strong>Chrome or Safari</strong> for the best experience.
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="min-h-8 px-2.5 py-1 rounded-lg bg-white hover:bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-[#0D9488]" strokeWidth={2} />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" strokeWidth={1.75} />
                <span>Copy link</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss browser notice"
            className="min-w-8 min-h-8 flex items-center justify-center rounded-lg text-[#B45309] hover:bg-[#FEF3C7] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );
}
