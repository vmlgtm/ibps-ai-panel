export type PanelSeatId = 1 | 2 | 3 | 4;

export type ClassicVoiceName = 'Charon' | 'Fenrir' | 'Kore' | 'Puck';

export type VoiceName = string;

export interface ResolvedPanelistVoice {
  voiceName: string;
  displayName?: string;
  accent?: string;
  languageCode?: string;
  gender?: string;
  pitch?: string;
  description?: string;
  source: 'catalog' | 'fallback';
}

export type PanelistVoiceMap = Partial<Record<PanelSeatId, ResolvedPanelistVoice>>;

export interface CandidateProfile {
  name: string;
  degree: string;
  stream: string;
  graduationYear: string;
  hometown: string;
  state: string;
  careerStatus: 'fresher' | 'gap' | 'working';
  gapOrWorkDetails: string;
  hobbies: string;
  languagePref: 'english' | 'hinglish' | 'hindi';
  sessionMode: 'quick' | 'full';
  targetExam: 'IBPS PO' | 'SBI PO';
  resumeHighlights?: string;
  preferredBank?: string;
  includeCurrentAffairs?: boolean;
  boardTemperament?: 'standard' | 'stress';
  drillSeat?: PanelSeatId | null;
  isFreeTrial?: boolean;
}

export const EMPTY_CANDIDATE_PROFILE: CandidateProfile = {
  name: '',
  degree: '',
  stream: '',
  graduationYear: '',
  hometown: '',
  state: '',
  careerStatus: 'fresher',
  gapOrWorkDetails: '',
  hobbies: '',
  languagePref: 'english',
  sessionMode: 'full',
  targetExam: 'IBPS PO',
  preferredBank: '',
  includeCurrentAffairs: true,
  boardTemperament: 'standard',
  drillSeat: null,
};

export interface PanelistConfig {
  seat: PanelSeatId;
  name: string;
  shortName: string;
  title: string;
  shortRole: string;
  roleFocus: string;
  age: number;
  voiceName: VoiceName;
  avatarInitials: string;
  avatarSrc: string;
  greetingQuote: string;
  accentColor: string;
  tileBg: string;
  tileBorder: string;
  bio: string;
}

export interface TranscriptEntry {
  id: string;
  speaker: 'panelist' | 'candidate' | 'system';
  seat?: PanelSeatId;
  speakerName: string;
  text: string;
  timestamp: number;
}

export interface CurrentAffairBrief {
  headline: string;
  dateWindow: string;
  category: 'rbi_banking' | 'macro_policy' | 'state_local' | 'domain_linked';
  verifiedFacts: string[];
  questionHook: string;
  targetSeat: 1 | 2 | 3;
  sourceTitle?: string;
  sourceUrl?: string;
}

export interface LiveRbiRates {
  asOf: string;
  repoRate: string;
  sdfRate: string;
  msfRate: string;
  bankRate: string;
  crr: string;
  slr: string;
  mpcStance?: string;
}

export interface PreferredBankBrief {
  bankName: string;
  headquarters: string;
  mdAndCeo: string;
  tagline: string;
  recentHighlights: string[];
}

export interface DeliveryMetrics {
  totalCandidateWords: number;
  answeredCount: number;
  avgWordsPerAnswer: number;
  pacingLabel: 'Too Brief' | 'Concise' | 'Balanced' | 'Detailed' | 'Verbose';
  fillerCounts: Array<{ word: string; count: number }>;
}

export interface PreInterviewDossier {
  hometownFacts: string[];
  degreeCrossQuestions: string[];
  currentBankingTopics: string[];
  rbiQuickRef: string;
  roundNumber?: number;
  avoidedQuestions?: string[];
  seatAngles?: {
    seat1: string;
    seat2: string;
    seat3: string;
    seat4: string;
  };
  isLiveGrounded?: boolean;
  generatedAt?: string;
  currentAffairs?: CurrentAffairBrief[];
  liveRbiRates?: LiveRbiRates;
  preferredBankBrief?: PreferredBankBrief | null;
  weaknessFocus?: string[];
}

export interface EvaluationReport {
  overallScore: number;
  verdict: 'Selected (High Merit)' | 'Selected (Borderline)' | 'Waitlisted' | 'Needs Improvement';
  drillSeat?: PanelSeatId | null;
  deliveryMetrics?: DeliveryMetrics;
  categoryScores: {
    bankingAwareness: { score: number; max: 30; note: string; notApplicable?: boolean };
    personalProfileConviction: { score: number; max: 25; note: string; notApplicable?: boolean };
    situationalOfficerQualities: { score: number; max: 20; note: string; notApplicable?: boolean };
    honestyAntiBluff: { score: number; max: 15; note: string; bluffsDetected: string[]; notApplicable?: boolean };
    communicationAndBodyLanguage: { score: number; max: 10; note: string; webcamObservations: string[]; notApplicable?: boolean };
  };
  questionByQuestion: Array<{
    question: string;
    askedBy: string;
    candidateAnswer: string;
    scoreOutOf10: number;
    critique: string;
    idealModelAnswer: string;
  }>;
  topStrengths: string[];
  actionItems: string[];
}

export interface PastAttemptSummary {
  id: string;
  timestamp: number;
  roundNumber: number;
  candidateName: string;
  targetExam: 'IBPS PO' | 'SBI PO';
  drillSeat?: PanelSeatId | null;
  boardTemperament?: 'standard' | 'stress';
  overallScore: number;
  verdict: EvaluationReport['verdict'];
  categoryScores: {
    bankingAwareness: number;
    personalProfileConviction: number;
    situationalOfficerQualities: number;
    honestyAntiBluff: number;
    communicationAndBodyLanguage: number;
  };
  topWeaknesses: string[];
  bluffsDetected: string[];
  report: EvaluationReport;
  transcript: TranscriptEntry[];
  profile: CandidateProfile;
  dossier?: PreInterviewDossier | null;
}
