'use client';

import React from 'react';

interface CandidateAvatarProps {
  size?: 'sm' | 'md' | 'lg';
  incompleteDot?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-12 h-12',
};

const DOT_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-2.5 h-2.5 -top-0.5 -right-0.5',
  md: 'w-2.5 h-2.5 top-0 right-0',
  lg: 'w-3 h-3 top-0 right-0',
};

export function CandidateAvatar({
  size = 'sm',
  incompleteDot = false,
  className = '',
}: CandidateAvatarProps) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full border border-[#C7D2FE] bg-[#EEF2FF] shadow-2xs ${SIZE_CLASSES[size]} ${className}`}
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full rounded-full"
        aria-hidden="true"
      >
        {/* Soft pastel backdrop + subtle editorial arc matching panelist tiles */}
        <circle cx="32" cy="32" r="32" fill="#EEF2FF" />
        <path
          d="M52 12C59 18 63 26 63 36C63 51 50 64 33 64C22 64 13 59 7 51C16 55 28 54 39 46C49 38 54 25 52 12Z"
          fill="#E0E7FF"
        />

        {/* Formal navy blazer shoulders */}
        <path
          d="M10 64C12 50.5 20.5 43 32 43C43.5 43 52 50.5 54 64H10Z"
          fill="#1E293B"
        />
        {/* Subtle blazer lapel shading */}
        <path
          d="M24 44.2L29.5 60H21.5L18.5 48.5C20.2 46.6 22 45.2 24 44.2Z"
          fill="#0F172A"
          opacity="0.35"
        />
        <path
          d="M40 44.2L34.5 60H42.5L45.5 48.5C43.8 46.6 42 45.2 40 44.2Z"
          fill="#0F172A"
          opacity="0.35"
        />

        {/* Crisp white open collar */}
        <path d="M26 42.5L32 54.5L38 42.5H26Z" fill="#FFFFFF" />
        <path d="M25.5 42.8L29.2 52.2L23.5 49.5L25.5 42.8Z" fill="#F8FAFC" />
        <path d="M38.5 42.8L34.8 52.2L40.5 49.5L38.5 42.8Z" fill="#F8FAFC" />

        {/* Subtle indigo & teal candidate lapel pin */}
        <circle cx="41.5" cy="52" r="2.2" fill="#4F46E5" />
        <circle cx="41.5" cy="52" r="0.9" fill="#0D9488" />

        {/* Gender-neutral warm shaded neck */}
        <rect x="27.5" y="34" width="9" height="10" rx="4.5" fill="#C6865C" />
        <path d="M27.5 36.5C29.5 38.2 34.5 38.2 36.5 36.5V39.5C34.5 40.5 29.5 40.5 27.5 39.5V36.5Z" fill="#B06E44" />

        {/* Minimalist, stylized gender-neutral head silhouette (no gendered hair or facial features) */}
        <rect x="21" y="13" width="22" height="24" rx="11" fill="#D99B72" />
        <path
          d="M32 13C38.1 13 43 17.9 43 24V26C43 32.1 38.1 37 32 37C35.2 35.5 37.5 31.2 37.5 25C37.5 18.8 35.2 14.5 32 13Z"
          fill="#C6865C"
        />
      </svg>

      {incompleteDot && (
        <span
          aria-label="DAF profile incomplete"
          title="Complete your DAF profile"
          className={`absolute rounded-full bg-[#F59E0B] ring-2 ring-white ${DOT_CLASSES[size]}`}
        />
      )}
    </span>
  );
}
