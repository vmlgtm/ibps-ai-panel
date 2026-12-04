/**
 * Question Exclusion Memory & 4-Seat IBPS Sub-Topic Rotation Engine
 *
 * Persists asked questions and completed round counts in browser storage.
 * Deterministically rotates panelist interrogation angles across 4 seats
 * so candidate practice sessions simulate authentic multi-round IBPS / SBI PO interviews.
 */

import {
  CandidateProfile,
  EvaluationReport,
  PanelSeatId,
  PastAttemptSummary,
  TranscriptEntry,
} from './types';

export const STORAGE_KEY_PAST_QUESTIONS = 'merit_past_questions';
export const STORAGE_KEY_ROUND_COUNT = 'merit_round_count';
export const STORAGE_KEY_ATTEMPT_HISTORY = 'merit_attempt_history';

export interface QuestionHistory {
  roundCount: number;
  pastQuestions: string[];
}

export interface SeatAngles {
  seat1: string;
  seat2: string;
  seat3: string;
  seat4: string;
}

export const SEAT_1_ROTATION_POOL: string[] = [
  'Core Profile & Motivation: Self-introduction, why banking after your specific graduation stream, and long-term career vision in a PSU bank.',
  'District Economy & Roots: Hometown economic activities, GI tags / One District One Product (ODOP), family background, and adaptability to all-India postings.',
  'PSU vs. Private/FinTech & Leadership: Why join a Public Sector Bank over private banks or IT/corporate roles, personal strengths/weaknesses, and a past leadership or pressure example.',
  'Hobbies, Ethics & Work-Life: Deep dive into stated hobbies/extracurriculars, how you handle exam/work stress, and what makes a good Scale-I Probationary Officer on Day 1.',
];

export const SEAT_2_ROTATION_POOL: string[] = [
  'Monetary Policy & Inflation: Repo Rate, SDF, MSF, Bank Rate, CRR, SLR, MPC stance, and how RBI balances inflation vs. GDP growth.',
  'Asset Quality & Bad Loan Recovery: SMA-0/1/2 classification, 90-day NPA norm, Sub-standard/Doubtful/Loss assets, Provisioning, SARFAESI Act (₹1L limit), IBC, and NARCL.',
  'Digital Banking & Cyber Fraud Controls: UPI, UPI Lite, UPI 123Pay, CBDC (e-Rupee), Mule accounts (MuleHunter.AI), Digital Lending Guidelines, and protecting customers from phishing/digital arrest scams.',
  'Financial Inclusion & Priority Sector Lending: PSL 40% target (18% Agri, 10% SMF, 7.5% Micro, 12% Weaker Sections), PMJDY, Mudra (Shishu, Kishore, Tarun, Tarun Plus up to ₹20L), Kisan Credit Card (KCC), and SHGs.',
  'Day-to-Day Branch Operations: CASA ratio, KYC/AML norms, Negotiable Instruments Act (Crossed vs. Bearer vs. Stale cheques), Nomination vs. Joint Account survivorship, DICGC ₹5L insurance, and Retail vs. Corporate lending.',
];

export const SEAT_3_ROTATION_POOL: string[] = [
  'Degree-to-Banking Application: Practical ways your specific graduation subject applies to credit appraisal, MSME assessment, risk analysis, or branch technology.',
  'Union Budget, Fiscal Policy & Macro: Fiscal deficit targets, Capital Expenditure (Capex), CPI vs. WPI inflation, GDP growth drivers, and direct/indirect tax trends.',
  'External Sector, Currency & Trade: Rupee exchange rate dynamics, Forex reserves, Current Account Deficit (CAD), export credit, and global macroeconomic headwinds.',
  'Emerging Banking Trends: Green banking & ESG lending, AI & data analytics in public sector banks, Account Aggregator framework, and co-lending models between banks and NBFCs.',
];

export const SEAT_4_ROTATION_POOL: string[] = [
  'Rural Branch & Farmer Empathy (Hindi/Hinglish): Handling an agitated farmer at a rural branch facing a KCC or crop-insurance delay, explaining banking procedures in simple local language.',
  'Ethical Dilemma & VIP Pressure: A local politician or influential businessman pressures you to sanction an unviable Mudra/MSME loan with incomplete documents—how do you refuse tactfully without escalating conflict?',
  'Cyber Fraud / ATM Crisis at the Counter: An elderly pensioner is panicking at your branch because ₹40,000 was debited via a fraudulent link or failed ATM transaction—how do you calm them and act immediately?',
  'Branch Team Leadership as a Young Officer: As a newly posted 23-year-old Scale-I Officer, how will you earn respect and coordinate work with senior clerical staff who are 50+ years old and hesitant about new digital tools?',
];

/**
 * Returns the candidate's current round count and cumulative past questions.
 */
export function getQuestionHistory(): QuestionHistory {
  if (typeof window === 'undefined') {
    return { roundCount: 1, pastQuestions: [] };
  }

  try {
    const rawCount = localStorage.getItem(STORAGE_KEY_ROUND_COUNT);
    const parsedCount = rawCount ? parseInt(rawCount, 10) : 1;
    const roundCount = Number.isFinite(parsedCount) && parsedCount > 0 ? parsedCount : 1;

    const rawQuestions = localStorage.getItem(STORAGE_KEY_PAST_QUESTIONS);
    let pastQuestions: string[] = [];
    if (rawQuestions) {
      const parsed = JSON.parse(rawQuestions);
      if (Array.isArray(parsed)) {
        pastQuestions = parsed
          .map((q) => (typeof q === 'string' ? q.trim() : ''))
          .filter((q) => q.length > 5);
      }
    }

    return { roundCount, pastQuestions };
  } catch (err) {
    console.warn('Error reading question history from localStorage:', err);
    return { roundCount: 1, pastQuestions: [] };
  }
}

/**
 * Appends unique questions from a completed round (keeping up to last 50)
 * and increments the merit round count for the candidate.
 */
export function recordCompletedRoundQuestions(questions: string[]): void {
  if (typeof window === 'undefined') return;

  try {
    const history = getQuestionHistory();
    const existing = new Set(history.pastQuestions.map((q) => q.toLowerCase()));

    const newlyAdded: string[] = [];
    for (const q of questions) {
      const trimmed = q.trim();
      if (trimmed.length > 8 && !existing.has(trimmed.toLowerCase())) {
        existing.add(trimmed.toLowerCase());
        newlyAdded.push(trimmed);
      }
    }

    const merged = [...history.pastQuestions, ...newlyAdded].slice(-50);
    const nextRoundCount = history.roundCount + 1;

    localStorage.setItem(STORAGE_KEY_PAST_QUESTIONS, JSON.stringify(merged));
    localStorage.setItem(STORAGE_KEY_ROUND_COUNT, String(nextRoundCount));
  } catch (err) {
    console.warn('Error recording completed round questions:', err);
  }
}

/**
 * Clears question history and resets the round count back to Round 1.
 */
export function resetQuestionHistory(): void {
  if (typeof window === 'undefined') return;

  try {
    localStorage.removeItem(STORAGE_KEY_PAST_QUESTIONS);
    localStorage.setItem(STORAGE_KEY_ROUND_COUNT, '1');
  } catch (err) {
    console.warn('Error resetting question history:', err);
  }
}

/**
 * Selects rotated sub-topic angles for each of the 4 panelist seats based on round number.
 */
export function pickSessionAngles(roundIndex: number = 1): SeatAngles {
  const safeIndex = Math.max(1, Math.floor(roundIndex)) - 1;

  const seat1 = SEAT_1_ROTATION_POOL[safeIndex % SEAT_1_ROTATION_POOL.length];
  const seat2 = SEAT_2_ROTATION_POOL[safeIndex % SEAT_2_ROTATION_POOL.length];
  const seat3 = SEAT_3_ROTATION_POOL[safeIndex % SEAT_3_ROTATION_POOL.length];
  const seat4 = SEAT_4_ROTATION_POOL[safeIndex % SEAT_4_ROTATION_POOL.length];

  return { seat1, seat2, seat3, seat4 };
}

export function getAttemptHistory(): PastAttemptSummary[] {
  if (typeof window === 'undefined') return [];

  try {
    const raw = localStorage.getItem(STORAGE_KEY_ATTEMPT_HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string' && typeof item.overallScore === 'number')
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  } catch (err) {
    console.warn('Error reading attempt history from localStorage:', err);
    return [];
  }
}

export function saveAttemptToHistory(attempt: PastAttemptSummary): PastAttemptSummary[] {
  if (typeof window === 'undefined') return [];

  const existing = getAttemptHistory().filter((item) => item.id !== attempt.id);
  const fullUpdated = [attempt, ...existing]
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
    .slice(0, 12);

  const candidates: PastAttemptSummary[][] = [
    fullUpdated,
    fullUpdated.map((item) => ({ ...item, dossier: null })),
    fullUpdated.map((item, idx) => ({
      ...item,
      dossier: null,
      transcript: idx === 0 ? item.transcript : [],
    })),
    fullUpdated.slice(0, 5).map((item, idx) => ({
      ...item,
      dossier: null,
      transcript: idx === 0 ? item.transcript : [],
    })),
    fullUpdated.slice(0, 3).map((item) => ({
      ...item,
      dossier: null,
      transcript: [],
    })),
    [{ ...attempt, dossier: null, transcript: [] }],
  ];

  for (const candidate of candidates) {
    try {
      localStorage.setItem(STORAGE_KEY_ATTEMPT_HISTORY, JSON.stringify(candidate));
      return candidate;
    } catch {
      // Retry with smaller payload on QuotaExceededError
    }
  }

  console.warn('Unable to persist attempt history to localStorage even after compaction.');
  return existing;
}

export interface DbAttemptRecord {
  id: string;
  targetExam: string;
  sessionMode: string;
  drillSeat: number | null;
  overallScore: number;
  verdict: string;
  createdAt: string;
  reportJson?: EvaluationReport | null;
}

export function synthesizeTranscriptFromReport(
  report?: EvaluationReport | null,
  baseTimestamp = Date.now()
): TranscriptEntry[] {
  const questions = report?.questionByQuestion;
  if (!Array.isArray(questions) || questions.length === 0) return [];

  const entries: TranscriptEntry[] = [];
  questions.forEach((q, idx) => {
    const qText = (q.question || '').trim();
    if (qText) {
      entries.push({
        id: `db_q_${idx}`,
        speaker: 'panelist',
        speakerName: q.askedBy || 'Board Panelist',
        text: qText,
        timestamp: baseTimestamp + idx * 2000,
      });
    }
    const ans = (q.candidateAnswer || '').trim();
    if (ans && ans !== '(No response provided by candidate)') {
      entries.push({
        id: `db_a_${idx}`,
        speaker: 'candidate',
        speakerName: 'Candidate',
        text: ans,
        timestamp: baseTimestamp + idx * 2000 + 1000,
      });
    }
  });

  return entries;
}

export function buildPastAttemptFromDb(
  attempt: DbAttemptRecord,
  fallbackProfile: CandidateProfile
): PastAttemptSummary {
  const timestamp = new Date(attempt.createdAt).getTime() || Date.now();
  const report = attempt.reportJson ?? null;
  const targetExam: 'IBPS PO' | 'SBI PO' = attempt.targetExam === 'SBI PO' ? 'SBI PO' : 'IBPS PO';
  const drillSeat =
    attempt.drillSeat !== null && attempt.drillSeat !== undefined
      ? (attempt.drillSeat as PanelSeatId)
      : null;

  const categoryEntries = Object.entries(report?.categoryScores || {}) as Array<
    [keyof EvaluationReport['categoryScores'], { score: number; max: number; notApplicable?: boolean }]
  >;
  const topWeaknesses = categoryEntries
    .filter(([, val]) => val && !val.notApplicable && val.max > 0 && (val.score / val.max) * 100 < 65)
    .map(([key]) => String(key));

  const bluffsDetected = report?.categoryScores?.honestyAntiBluff?.bluffsDetected || [];

  return {
    id: `db_${attempt.id}`,
    timestamp,
    roundNumber: 1,
    candidateName: fallbackProfile.name?.trim() || 'Candidate',
    targetExam,
    drillSeat,
    boardTemperament: fallbackProfile.boardTemperament ?? 'standard',
    overallScore: attempt.overallScore,
    verdict: attempt.verdict as EvaluationReport['verdict'],
    categoryScores: {
      bankingAwareness: report?.categoryScores?.bankingAwareness?.score || 0,
      personalProfileConviction: report?.categoryScores?.personalProfileConviction?.score || 0,
      situationalOfficerQualities: report?.categoryScores?.situationalOfficerQualities?.score || 0,
      honestyAntiBluff: report?.categoryScores?.honestyAntiBluff?.score || 0,
      communicationAndBodyLanguage: report?.categoryScores?.communicationAndBodyLanguage?.score || 0,
    },
    topWeaknesses,
    bluffsDetected,
    report: report as EvaluationReport,
    transcript: synthesizeTranscriptFromReport(report, timestamp),
    profile: {
      ...fallbackProfile,
      targetExam,
      drillSeat,
      sessionMode: attempt.sessionMode === 'quick' ? 'quick' : 'full',
    },
    dossier: null,
  };
}

export function mergeAttemptHistories(
  localAttempts: PastAttemptSummary[],
  dbAttempts: DbAttemptRecord[],
  fallbackProfile: CandidateProfile
): PastAttemptSummary[] {
  const merged = [...localAttempts];

  for (const dbAttempt of dbAttempts) {
    const dbTimestamp = new Date(dbAttempt.createdAt).getTime() || Date.now();
    const dbSeat = dbAttempt.drillSeat ?? null;
    const dbExam = dbAttempt.targetExam === 'SBI PO' ? 'SBI PO' : 'IBPS PO';
    const isDuplicate = localAttempts.some(
      (local) =>
        local.overallScore === dbAttempt.overallScore &&
        local.targetExam === dbExam &&
        (local.drillSeat ?? null) === dbSeat &&
        Math.abs((local.timestamp || 0) - dbTimestamp) <= 120_000
    );
    if (!isDuplicate) {
      merged.push(buildPastAttemptFromDb(dbAttempt, fallbackProfile));
    }
  }

  return merged.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

export function clearAttemptHistory(): void {
  if (typeof window === 'undefined') return;

  try {
    localStorage.removeItem(STORAGE_KEY_ATTEMPT_HISTORY);
  } catch (err) {
    console.warn('Error clearing attempt history:', err);
  }
}

export interface WeakCategoryInsight {
  key: keyof EvaluationReport['categoryScores'];
  label: string;
  avgPct: number;
  recommendedSeat: PanelSeatId;
}

export interface WeaknessProfile {
  weakCategories: WeakCategoryInsight[];
  recentBluffs: string[];
  recommendedDrillSeat: PanelSeatId | null;
  summaryLines: string[];
}

const CATEGORY_METADATA: Array<{
  key: keyof EvaluationReport['categoryScores'];
  label: string;
  max: number;
  recommendedSeat: PanelSeatId;
  drillAdvice: string;
}> = [
  {
    key: 'bankingAwareness',
    label: 'Banking Awareness',
    max: 30,
    recommendedSeat: 2,
    drillAdvice: 'drill RBI policy mechanisms, PSL norms, and current banking developments.',
  },
  {
    key: 'personalProfileConviction',
    label: 'Profile & Degree Conviction',
    max: 25,
    recommendedSeat: 1,
    drillAdvice: 'sharpen career rationale, stream-to-banking linkage, and hometown knowledge.',
  },
  {
    key: 'situationalOfficerQualities',
    label: 'Situational Officer Qualities',
    max: 20,
    recommendedSeat: 4,
    drillAdvice: 'practice calm branch crisis handling, ethical refusals, and rural Hindi communication.',
  },
  {
    key: 'honestyAntiBluff',
    label: 'Honesty & Anti-Bluff Integrity',
    max: 15,
    recommendedSeat: 2,
    drillAdvice: 'avoid guessing unknown figures; admit gaps gracefully instead of bluffing.',
  },
  {
    key: 'communicationAndBodyLanguage',
    label: 'Communication & Composure',
    max: 10,
    recommendedSeat: 1,
    drillAdvice: 'deliver crisp, structured spoken answers with steady posture and pacing.',
  },
];

export function deriveWeaknessProfile(attempts: PastAttemptSummary[]): WeaknessProfile {
  if (!attempts || attempts.length === 0) {
    return {
      weakCategories: [],
      recentBluffs: [],
      recommendedDrillSeat: null,
      summaryLines: [],
    };
  }

  const recent = attempts.slice(0, 5);
  const weakCategories: WeakCategoryInsight[] = [];

  for (const meta of CATEGORY_METADATA) {
    const samples: number[] = [];
    for (const attempt of recent) {
      const catReport = attempt.report?.categoryScores?.[meta.key];
      if (catReport?.notApplicable) continue;
      const score = catReport ? catReport.score : attempt.categoryScores?.[meta.key];
      if (typeof score === 'number' && Number.isFinite(score)) {
        samples.push((score / meta.max) * 100);
      }
    }

    if (samples.length > 0) {
      const avgPct = Math.round(samples.reduce((sum, val) => sum + val, 0) / samples.length);
      if (avgPct < 65) {
        weakCategories.push({
          key: meta.key,
          label: meta.label,
          avgPct,
          recommendedSeat: meta.recommendedSeat,
        });
      }
    }
  }

  weakCategories.sort((a, b) => a.avgPct - b.avgPct);

  const bluffSet = new Set<string>();
  const recentBluffs: string[] = [];
  for (const attempt of recent) {
    const bluffs = [
      ...(attempt.bluffsDetected || []),
      ...(attempt.report?.categoryScores?.honestyAntiBluff?.bluffsDetected || []),
    ];
    for (const b of bluffs) {
      const trimmed = (b || '').trim();
      if (trimmed && !bluffSet.has(trimmed.toLowerCase())) {
        bluffSet.add(trimmed.toLowerCase());
        recentBluffs.push(trimmed);
        if (recentBluffs.length >= 4) break;
      }
    }
    if (recentBluffs.length >= 4) break;
  }

  const summaryLines: string[] = [];
  for (const weak of weakCategories.slice(0, 3)) {
    const meta = CATEGORY_METADATA.find((m) => m.key === weak.key);
    summaryLines.push(
      `${weak.label} averaged ${weak.avgPct}% — ${meta?.drillAdvice || 'focus on stronger accuracy.'}`
    );
  }
  if (recentBluffs.length > 0 && summaryLines.length < 4) {
    summaryLines.push(`Recent factual slips/bluffs to cross-check: ${recentBluffs.slice(0, 2).join('; ')}.`);
  }

  return {
    weakCategories,
    recentBluffs,
    recommendedDrillSeat: weakCategories[0]?.recommendedSeat || null,
    summaryLines,
  };
}
