export type MeritExam = 'IBPS PO' | 'SBI PO';

export interface MeritExamConfig {
  mainsMax: number;
  mainsWeight: number;
  secondMax: number;
  secondWeight: number;
  secondLabel: string;
  secondShortLabel: string;
  defaultMains: number;
  defaultSecond: number;
  scenarioDeltas: readonly number[];
  tabLabel: string;
  shortTabLabel: string;
}

/**
 * IBPS PO keeps the published 225-mark Mains paper at 80 and the 100-mark
 * interview at 20.
 *
 * SBI PO follows advertisement CRPD/PO/2026-27/09 (detailed advt. on
 * sbi.bank.in, the host sbi.co.in now points candidates to): Mains objective
 * 200 + descriptive 30 = 230, normalised to 75; Phase III is Group Exercise
 * 20 + Interview 30 = 50, normalised to 25. Preliminary marks are excluded.
 */
export const MERIT_EXAMS: Record<MeritExam, MeritExamConfig> = {
  'IBPS PO': {
    mainsMax: 225,
    mainsWeight: 80,
    secondMax: 100,
    secondWeight: 20,
    secondLabel: 'Interview Score (out of 100)',
    secondShortLabel: 'Interview',
    defaultMains: 95,
    defaultSecond: 72,
    scenarioDeltas: [-10, 0, 15, 25],
    tabLabel: 'IBPS PO (/225)',
    shortTabLabel: 'IBPS (/225)',
  },
  'SBI PO': {
    mainsMax: 230,
    mainsWeight: 75,
    secondMax: 50,
    secondWeight: 25,
    secondLabel: 'Phase III — Group Exercise + Interview (out of 50)',
    secondShortLabel: 'Phase III',
    defaultMains: 100,
    defaultSecond: 36,
    scenarioDeltas: [-5, 0, 8, 12],
    tabLabel: 'SBI PO (/230)',
    shortTabLabel: 'SBI (/230)',
  },
};

export function clampMeritScore(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(max, value));
}

export function projectFinalMerit(exam: MeritExam, mainsScore: number, secondScore: number) {
  const config = MERIT_EXAMS[exam];
  const mains = clampMeritScore(mainsScore, config.mainsMax);
  const second = clampMeritScore(secondScore, config.secondMax);
  const mainsWeighted = (mains / config.mainsMax) * config.mainsWeight;
  const secondWeighted = (second / config.secondMax) * config.secondWeight;
  return {
    mains,
    second,
    mainsWeighted,
    secondWeighted,
    total: mainsWeighted + secondWeighted,
  };
}

export function scaleSecondScore(score: number, fromMax: number, toMax: number): number {
  if (!Number.isFinite(score) || fromMax <= 0) return 0;
  return clampMeritScore(Math.round((score / fromMax) * toMax), toMax);
}

export function meritRatioLabel(exam: MeritExam): string {
  const config = MERIT_EXAMS[exam];
  return `${config.mainsWeight}:${config.secondWeight}`;
}
