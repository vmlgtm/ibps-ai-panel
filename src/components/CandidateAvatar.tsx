'use client';

import React from 'react';

interface CandidateAvatarProps {
  name?: string | null;
  email?: string | null;
  size?: 'sm' | 'md' | 'lg';
  incompleteDot?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
};

const DOT_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-2.5 h-2.5 -top-0.5 -right-0.5',
  md: 'w-2.5 h-2.5 top-0 right-0',
  lg: 'w-3 h-3 top-0 right-0',
};

function getInitials(name?: string | null, email?: string | null): string {
  const cleanedName = name?.trim();
  if (cleanedName) {
    const parts = cleanedName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    if (parts[0].length >= 2) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return parts[0][0].toUpperCase();
  }

  const emailLocal = email?.trim().split('@')[0];
  if (emailLocal && emailLocal.length > 0) {
    return emailLocal[0].toUpperCase();
  }

  return 'C';
}

export function CandidateAvatar({
  name,
  email,
  size = 'sm',
  incompleteDot = false,
  className = '',
}: CandidateAvatarProps) {
  const initials = getInitials(name, email);

  return (
    <span
      className={`relative inline-flex shrink-0 select-none items-center justify-center rounded-full border border-[#C7D2FE] bg-gradient-to-br from-[#EEF2FF] via-[#E0E7FF] to-[#CCFBF1] font-display font-bold tracking-tight text-[#312E81] shadow-2xs ${SIZE_CLASSES[size]} ${className}`}
    >
      <span aria-hidden="true">{initials}</span>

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
