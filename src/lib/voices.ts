import type { GoogleGenAI } from '@google/genai';
import type {
  ClassicVoiceName,
  PanelSeatId,
  ResolvedPanelistVoice,
} from './types';

export interface CatalogVoiceCandidate {
  id?: string;
  display_name?: string;
  accent?: string;
  gender?: string;
  language_code?: string;
  region_code?: string;
  pitch?: string;
  persona?: string;
  description?: string;
  context?: string;
}

export const CLASSIC_FALLBACK_VOICES: Record<PanelSeatId, ClassicVoiceName> = {
  1: 'Charon',
  2: 'Fenrir',
  3: 'Kore',
  4: 'Puck',
};

interface SeatVoiceProfile {
  seat: PanelSeatId;
  preferredGender: 'male' | 'female';
  enInBonus: number;
  hiInBonus: number;
  pitchWeights: Partial<Record<'low' | 'medium' | 'high', number>>;
  keywords: RegExp;
}

const SEAT_VOICE_PROFILES: Record<PanelSeatId, SeatVoiceProfile> = {
  1: {
    seat: 1,
    preferredGender: 'male',
    enInBonus: 30,
    hiInBonus: 12,
    pitchWeights: { low: 12, medium: 5 },
    keywords:
      /\b(warm|mature|authoritative|calm|deep|commanding|senior|executive|composed|narrator)\b/gi,
  },
  2: {
    seat: 2,
    preferredGender: 'male',
    enInBonus: 30,
    hiInBonus: 10,
    pitchWeights: { medium: 10, low: 8 },
    keywords:
      /\b(firm|informative|clear|professional|news|crisp|analytical|serious|measured|confident)\b/gi,
  },
  3: {
    seat: 3,
    preferredGender: 'female',
    enInBonus: 30,
    hiInBonus: 12,
    pitchWeights: { medium: 10, low: 8 },
    keywords:
      /\b(clear|warm|knowledgeable|articulate|academic|professional|composed|confident|mature|authoritative)\b/gi,
  },
  4: {
    seat: 4,
    preferredGender: 'male',
    enInBonus: 26,
    hiInBonus: 24,
    pitchWeights: { medium: 10, low: 8 },
    keywords:
      /\b(friendly|conversational|warm|grounded|approachable|expressive|lively)\b/gi,
  },
};

function makeFallbackVoice(seat: PanelSeatId): ResolvedPanelistVoice {
  const voiceName = CLASSIC_FALLBACK_VOICES[seat];
  return {
    voiceName,
    displayName: voiceName,
    source: 'fallback',
  };
}

/**
 * Returns the default 4 classic Gemini Live voices keyed by panelist seat.
 */
export function getFallbackPanelistVoices(): Record<
  PanelSeatId,
  ResolvedPanelistVoice
> {
  return {
    1: makeFallbackVoice(1),
    2: makeFallbackVoice(2),
    3: makeFallbackVoice(3),
    4: makeFallbackVoice(4),
  };
}

function isIndianVoice(candidate: CatalogVoiceCandidate): boolean {
  const id = candidate.id?.trim();
  if (!id) return false;

  if (/^(en|hi)-IN$/i.test(candidate.language_code?.trim() || '')) return true;
  if (candidate.region_code?.trim().toUpperCase() === 'IN') return true;
  if (/\bindian\b/i.test(candidate.accent || '')) return true;
  if (/\bindian\b/i.test(candidate.description || '')) return true;
  return false;
}

function normalizeGender(raw?: string): 'male' | 'female' | 'neutral' | '' {
  const val = raw?.trim().toLowerCase() || '';
  if (val === 'male' || val === 'female' || val === 'neutral') return val;
  return '';
}

function isGenderCompatible(
  candidateGender: 'male' | 'female' | 'neutral' | '',
  preferredGender: 'male' | 'female',
  strictFemaleAvailable: boolean
): boolean {
  if (preferredGender === 'female' && strictFemaleAvailable) {
    return candidateGender === 'female';
  }
  if (!candidateGender || candidateGender === 'neutral') return true;
  return candidateGender === preferredGender;
}

function scoreCandidateForSeat(
  candidate: CatalogVoiceCandidate,
  profile: SeatVoiceProfile
): number {
  let score = 0;

  const lang = candidate.language_code?.trim().toLowerCase() || '';
  if (lang === 'en-in') {
    score += profile.enInBonus;
  } else if (lang === 'hi-in') {
    score += profile.hiInBonus;
  }

  const hasIndianAccentOrRegion =
    candidate.region_code?.trim().toUpperCase() === 'IN' ||
    /\bindian\b/i.test(candidate.accent || '');
  if (hasIndianAccentOrRegion) {
    score += 20;
  }

  const gender = normalizeGender(candidate.gender);
  if (gender === profile.preferredGender) {
    score += 25;
  } else if (gender && gender !== 'neutral') {
    score -= 100;
  }

  const pitch = candidate.pitch?.trim().toLowerCase() as
    | 'low'
    | 'medium'
    | 'high'
    | undefined;
  if (pitch && profile.pitchWeights[pitch]) {
    score += profile.pitchWeights[pitch] || 0;
  }

  const textBlob = [
    candidate.persona,
    candidate.description,
    candidate.context,
  ]
    .filter(Boolean)
    .join(' ');
  const matches = textBlob.match(profile.keywords);
  if (matches) {
    // Deduplicate matched keywords so repeated words do not over-weight one voice
    const uniqueMatches = new Set(matches.map((m) => m.toLowerCase()));
    score += uniqueMatches.size * 6;
  }

  return score;
}

function toResolvedCatalogVoice(
  candidate: CatalogVoiceCandidate
): ResolvedPanelistVoice {
  const voiceName = candidate.id!.trim();
  return {
    voiceName,
    displayName: candidate.display_name?.trim() || voiceName,
    accent: candidate.accent?.trim() || undefined,
    languageCode: candidate.language_code?.trim() || undefined,
    gender: candidate.gender?.trim() || undefined,
    pitch: candidate.pitch?.trim() || undefined,
    description: candidate.description?.trim() || undefined,
    source: 'catalog',
  };
}

/**
 * Selects 4 distinct Indian-accented voices (Seats 1–4) from catalog candidates,
 * falling back to classic voices per seat if no matching Indian voice is available.
 */
export function selectIndianPanelistVoices(
  candidates: CatalogVoiceCandidate[]
): Record<PanelSeatId, ResolvedPanelistVoice> {
  const indianCandidates = candidates.filter(isIndianVoice);
  if (indianCandidates.length === 0) {
    return getFallbackPanelistVoices();
  }

  const hasFemaleIndianVoice = indianCandidates.some(
    (c) => normalizeGender(c.gender) === 'female'
  );

  const usedIds = new Set<string>();
  const result = getFallbackPanelistVoices();

  // Assign Seat 3 first when female voices exist so neutral/unspecified voices aren't exhausted,
  // while keeping Seats 1 -> 2 -> 4 in priority order.
  const assignmentOrder: PanelSeatId[] = [3, 1, 2, 4];

  for (const seat of assignmentOrder) {
    const profile = SEAT_VOICE_PROFILES[seat];
    let bestCandidate: CatalogVoiceCandidate | null = null;
    let bestScore = -Infinity;

    for (const candidate of indianCandidates) {
      const id = candidate.id?.trim();
      if (!id || usedIds.has(id)) continue;

      const gender = normalizeGender(candidate.gender);
      if (
        !isGenderCompatible(
          gender,
          profile.preferredGender,
          hasFemaleIndianVoice
        )
      ) {
        continue;
      }

      const score = scoreCandidateForSeat(candidate, profile);
      if (score > bestScore) {
        bestScore = score;
        bestCandidate = candidate;
      }
    }

    if (bestCandidate?.id) {
      usedIds.add(bestCandidate.id.trim());
      result[seat] = toResolvedCatalogVoice(bestCandidate);
    }
  }

  return result;
}

function mergeVoicesIntoMap(
  byId: Map<string, CatalogVoiceCandidate>,
  voices: CatalogVoiceCandidate[] | undefined
): void {
  if (!Array.isArray(voices)) return;
  for (const v of voices) {
    const id = v.id?.trim();
    if (!id || byId.has(id)) continue;
    byId.set(id, {
      id,
      display_name: v.display_name,
      accent: v.accent,
      gender: v.gender,
      language_code: v.language_code,
      region_code: v.region_code,
      pitch: v.pitch ? String(v.pitch) : undefined,
      persona: v.persona,
      description: v.description,
      context: v.context,
    });
  }
}

/**
 * Queries Gemini's Extended Voice Library for prebuilt Indian voices with a bounded timeout.
 * Never throws; returns classic fallback voices if discovery fails or times out.
 */
export async function discoverIndianPanelistVoices(
  client: GoogleGenAI,
  timeoutMs = 3500
): Promise<Record<PanelSeatId, ResolvedPanelistVoice>> {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const discoveryPromise = (async () => {
    const byId = new Map<string, CatalogVoiceCandidate>();

    const primary = await client.voices.list({
      type: ['prebuilt'],
      language_code: ['en-IN', 'hi-IN'],
      page_size: 200,
    });
    mergeVoicesIntoMap(byId, primary.voices);

    const hasMale = Array.from(byId.values()).some(
      (v) => normalizeGender(v.gender) === 'male'
    );
    const hasFemale = Array.from(byId.values()).some(
      (v) => normalizeGender(v.gender) === 'female'
    );

    if (byId.size < 8 || !hasMale || !hasFemale) {
      const secondaryResults = await Promise.allSettled([
        client.voices.list({
          type: ['prebuilt'],
          region_code: ['IN'],
          page_size: 200,
        }),
        client.voices.list({
          type: ['prebuilt'],
          accent: ['Indian'],
          page_size: 200,
        }),
      ]);

      for (const settled of secondaryResults) {
        if (settled.status === 'fulfilled') {
          mergeVoicesIntoMap(byId, settled.value.voices);
        }
      }
    }

    return selectIndianPanelistVoices(Array.from(byId.values()));
  })();

  const timeoutPromise = new Promise<Record<PanelSeatId, ResolvedPanelistVoice>>(
    (_, reject) => {
      timer = setTimeout(
        () => reject(new Error('voices.list timeout')),
        timeoutMs
      );
    }
  );

  try {
    return await Promise.race([discoveryPromise, timeoutPromise]);
  } catch (err) {
    console.warn(
      'Indian voice discovery failed or timed out, using classic fallback voices:',
      err
    );
    return getFallbackPanelistVoices();
  } finally {
    if (timer) clearTimeout(timer);
  }
}
