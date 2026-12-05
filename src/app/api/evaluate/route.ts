import { NextResponse } from 'next/server';
import { and, eq, gt, sql } from 'drizzle-orm';
import { extractApiKeyFromRequest, getGeminiClient, toSafeApiError } from '@/lib/gemini-server';
import { auth } from '@/lib/auth/server';
import {
  candidateProfiles,
  freeTrialClaims,
  getDb,
  interviewAttempts,
  interviewSessions,
} from '@/db';
import { ensureFreeTrialClaimsTable } from '@/lib/anon-session';
import {
  CandidateProfile,
  DeliveryMetrics,
  EvaluationReport,
  PanelSeatId,
  PreInterviewDossier,
  TranscriptEntry,
} from '@/lib/types';
import { RBI_FACTSHEET_TEXT } from '@/lib/rbi-factsheet';

interface EvaluateRequestBody {
  profile: CandidateProfile;
  transcript: TranscriptEntry[];
  webcamSnapshots?: string[]; // Array of base64 data URLs (e.g. data:image/jpeg;base64,...)
  dossier?: PreInterviewDossier | null;
  sessionId?: string | null;
  durationSec?: number | null;
}

type CategoryKey = keyof EvaluationReport['categoryScores'];

const CATEGORY_MAX: Record<CategoryKey, number> = {
  bankingAwareness: 30,
  personalProfileConviction: 25,
  situationalOfficerQualities: 20,
  honestyAntiBluff: 15,
  communicationAndBodyLanguage: 10,
};

function getApplicableCategories(drillSeat?: PanelSeatId | null): CategoryKey[] {
  switch (drillSeat) {
    case 1:
      return ['personalProfileConviction', 'honestyAntiBluff', 'communicationAndBodyLanguage'];
    case 2:
      return ['bankingAwareness', 'honestyAntiBluff', 'communicationAndBodyLanguage'];
    case 3:
      return ['bankingAwareness', 'personalProfileConviction', 'honestyAntiBluff', 'communicationAndBodyLanguage'];
    case 4:
      return ['situationalOfficerQualities', 'honestyAntiBluff', 'communicationAndBodyLanguage'];
    default:
      return [
        'bankingAwareness',
        'personalProfileConviction',
        'situationalOfficerQualities',
        'honestyAntiBluff',
        'communicationAndBodyLanguage',
      ];
  }
}

function computeDeliveryMetrics(
  exchanges: InterviewExchange[],
  transcript: TranscriptEntry[]
): DeliveryMetrics {
  const candidateEntries = transcript.filter((e) => e.speaker === 'candidate');
  const fullCandidateText = candidateEntries.map((e) => (e.text || '').trim()).join(' ');
  const totalCandidateWords = fullCandidateText.split(/\s+/).filter(Boolean).length;
  const answeredCount = exchanges.filter((ex) => ex.candidateVerbatimAnswer.length > 0).length;
  const avgWordsPerAnswer = answeredCount > 0 ? Math.round(totalCandidateWords / answeredCount) : 0;

  let pacingLabel: DeliveryMetrics['pacingLabel'] = 'Balanced';
  if (avgWordsPerAnswer < 20) pacingLabel = 'Too Brief';
  else if (avgWordsPerAnswer <= 45) pacingLabel = 'Concise';
  else if (avgWordsPerAnswer <= 110) pacingLabel = 'Balanced';
  else if (avgWordsPerAnswer <= 160) pacingLabel = 'Detailed';
  else pacingLabel = 'Verbose';

  const fillerRegex = /\b(um+|uh+|actually|basically|like|you know|matlab|sort of|kind of)\b/gi;
  const countsMap = new Map<string, number>();
  let match: RegExpExecArray | null;
  while ((match = fillerRegex.exec(fullCandidateText)) !== null) {
    const normalized = match[1].toLowerCase().replace(/^um+$/, 'um').replace(/^uh+$/, 'uh');
    countsMap.set(normalized, (countsMap.get(normalized) || 0) + 1);
  }

  const fillerCounts = Array.from(countsMap.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word, count]) => ({ word, count }));

  return {
    totalCandidateWords,
    answeredCount,
    avgWordsPerAnswer,
    pacingLabel,
    fillerCounts,
  };
}

function buildLiveBenchmarksBlock(dossier?: PreInterviewDossier | null): string {
  if (!dossier) return '';
  const sections: string[] = [];

  if (dossier.liveRbiRates) {
    const r = dossier.liveRbiRates;
    sections.push(
      `LIVE RBI POLICY RATES (${r.asOf}): Repo: ${r.repoRate}, SDF: ${r.sdfRate}, MSF: ${r.msfRate}, Bank Rate: ${r.bankRate}, CRR: ${r.crr}, SLR: ${r.slr}${r.mpcStance ? `, MPC Stance: ${r.mpcStance}` : ''}.`
    );
  }

  if (dossier.preferredBankBrief) {
    const b = dossier.preferredBankBrief;
    sections.push(
      `PREFERRED BANK BRIEF (${b.bankName}): HQ: ${b.headquarters}, MD & CEO / Head: ${b.mdAndCeo}, Tagline: "${b.tagline}". Highlights: ${b.recentHighlights.join(' | ') || 'N/A'}.`
    );
  }

  if (dossier.currentAffairs && dossier.currentAffairs.length > 0) {
    const affairsText = dossier.currentAffairs
      .map(
        (c, i) =>
          `  ${i + 1}. [${c.dateWindow}] ${c.headline}\n     Verified Facts: ${c.verifiedFacts.join(' | ')}`
      )
      .join('\n');
    sections.push(`VERIFIED CURRENT AFFAIRS BRIEF:\n${affairsText}`);
  }

  if (sections.length === 0) return '';

  return `\nVERIFIED LIVE SESSION BENCHMARKS (AUTHORITATIVE — OVERRIDES STATIC FACTSHEET BELOW WHENEVER PRESENT; NEVER FLAG ACCURATE LIVE FIGURES OR CURRENT AFFAIRS FACTS HERE AS BLUFFS):\n\"\"\"\n${sections.join('\n\n')}\n\"\"\"\n`;
}

interface InterviewExchange {
  seat?: number;
  askedBy: string;
  questionText: string;
  candidateParts: string[];
  candidateVerbatimAnswer: string;
}

function isHandoverOrClosingRemark(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  const hasHandoverPhrase =
    /\b(take over|pass(?:ing)? (?:the )?(?:mic|baton|floor)|hand(?:ing)? over|over to (?:you|shri|dr|mr|ms|mrs|seat)|that(?:'s| will be) all from (?:my|our) side|leave the room|all the best|interview (?:is )?(?:now )?concluded|would you like to take)\b/i.test(
      trimmed
    );
  return hasHandoverPhrase || !trimmed.includes('?');
}

function buildStructuredExchanges(transcript: TranscriptEntry[]): InterviewExchange[] {
  const exchanges: InterviewExchange[] = [];
  let current: InterviewExchange | null = null;

  for (const entry of transcript) {
    const text = (entry.text || '').trim();
    if (!text) continue;
    if (entry.speaker === 'system') {
      current = null;
      continue;
    }

    if (entry.speaker === 'panelist') {
      if (
        current &&
        current.candidateParts.length === 0 &&
        current.seat === entry.seat &&
        current.askedBy === entry.speakerName
      ) {
        current.questionText = `${current.questionText} ${text}`.trim();
      } else {
        current = {
          seat: entry.seat,
          askedBy: entry.speakerName || 'Panelist',
          questionText: text,
          candidateParts: [],
          candidateVerbatimAnswer: '',
        };
        exchanges.push(current);
      }
    } else if (entry.speaker === 'candidate') {
      if (!current) {
        current = {
          askedBy: 'Board Panel',
          questionText: '(Opening interaction)',
          candidateParts: [],
          candidateVerbatimAnswer: '',
        };
        exchanges.push(current);
      }
      current.candidateParts.push(text);
    }
  }

  const answeredKeys = new Set<string>();
  for (const ex of exchanges) {
    ex.candidateVerbatimAnswer = ex.candidateParts.join(' ').trim();
    if (ex.candidateVerbatimAnswer.length > 0) {
      answeredKeys.add(`${ex.seat ?? ''}:${ex.askedBy}`);
    }
  }

  return exchanges.filter((ex) => {
    if (ex.candidateVerbatimAnswer.length > 0) return true;
    const seatKey = `${ex.seat ?? ''}:${ex.askedBy}`;
    if (answeredKeys.has(seatKey)) return false;
    if (isHandoverOrClosingRemark(ex.questionText)) return false;
    return true;
  });
}

function computeVerdict(score: number): EvaluationReport['verdict'] {
  if (score >= 80) return 'Selected (High Merit)';
  if (score >= 65) return 'Selected (Borderline)';
  if (score >= 50) return 'Waitlisted';
  return 'Needs Improvement';
}

function cleanJsonString(raw: string): string {
  let cleaned = raw.trim();
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.replace(/^```json\s*/, '').replace(/\s*```$/, '');
  } else if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```\s*/, '').replace(/\s*```$/, '');
  }
  return cleaned.trim();
}

export async function POST(request: Request) {
  let consumedEvaluationUserId: string | null = null;
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) {
      return NextResponse.json(
        { error: 'Unauthorized. Please sign in to continue.' },
        { status: 401 }
      );
    }

    const customKey = extractApiKeyFromRequest(request);
    const { client } = getGeminiClient(customKey);
    const body: EvaluateRequestBody = await request.json();

    const { profile, transcript, webcamSnapshots, dossier } = body;

    if (!profile) {
      return NextResponse.json({ error: 'Candidate profile is required' }, { status: 400 });
    }

    if (!transcript || !Array.isArray(transcript) || transcript.length === 0) {
      return NextResponse.json(
        { error: 'A transcript with interview dialogue is required for evaluation' },
        { status: 400 }
      );
    }

    const drillSeat = profile.drillSeat ?? null;
    const applicableCategories = getApplicableCategories(drillSeat);
    const applicableSet = new Set<CategoryKey>(applicableCategories);

    const exchanges = buildStructuredExchanges(transcript);
    const deliveryMetrics = computeDeliveryMetrics(exchanges, transcript);
    const totalExchanges = exchanges.length;
    const answeredExchanges = deliveryMetrics.answeredCount;
    const totalCandidateWords = deliveryMetrics.totalCandidateWords;

    // Deterministic zero-score report when no candidate responses were recorded
    if (answeredExchanges === 0 || totalCandidateWords === 0) {
      const zeroReport: EvaluationReport = {
        overallScore: 0,
        verdict: 'Needs Improvement',
        drillSeat,
        deliveryMetrics,
        categoryScores: {
          bankingAwareness: {
            score: 0,
            max: 30,
            notApplicable: !applicableSet.has('bankingAwareness'),
            note: !applicableSet.has('bankingAwareness')
              ? `Not assessed in this focused Seat ${drillSeat} drill.`
              : 'No candidate responses were recorded to assess banking awareness or RBI knowledge.',
          },
          personalProfileConviction: {
            score: 0,
            max: 25,
            notApplicable: !applicableSet.has('personalProfileConviction'),
            note: !applicableSet.has('personalProfileConviction')
              ? `Not assessed in this focused Seat ${drillSeat} drill.`
              : 'No candidate responses were recorded to evaluate profile conviction or career rationale.',
          },
          situationalOfficerQualities: {
            score: 0,
            max: 20,
            notApplicable: !applicableSet.has('situationalOfficerQualities'),
            note: !applicableSet.has('situationalOfficerQualities')
              ? `Not assessed in this focused Seat ${drillSeat} drill.`
              : 'No candidate responses were recorded for situational judgment or branch scenarios.',
          },
          honestyAntiBluff: {
            score: 0,
            max: 15,
            notApplicable: !applicableSet.has('honestyAntiBluff'),
            note: 'No spoken or typed answers were recorded in this session.',
            bluffsDetected: [],
          },
          communicationAndBodyLanguage: {
            score: 0,
            max: 10,
            notApplicable: !applicableSet.has('communicationAndBodyLanguage'),
            note: 'No verbal answers were recorded during the interview.',
            webcamObservations: [],
          },
        },
        questionByQuestion: exchanges.map((ex) => ({
          question: ex.questionText,
          askedBy: ex.askedBy,
          candidateAnswer: '(No response provided by candidate)',
          scoreOutOf10: 0,
          critique: 'No verbal or typed response was recorded from the candidate for this question.',
          idealModelAnswer:
            'Address the panelist respectfully, answer directly with concrete banking or personal context, and press Space / Done Speaking when finished.',
        })),
        topStrengths: ['No verbal or typed candidate responses were recorded to identify strengths.'],
        actionItems: [
          'Verify your microphone permissions and audio input level indicator in the self-view tile before starting.',
          'Speak clearly after the panelist finishes, then press Space or click "Done Speaking" (or use the Chat text fallback) to log your answer.',
          drillSeat
            ? `Complete all questions in this Seat ${drillSeat} drill so the board can grade your readiness.`
            : 'Complete questions across all four panel seats so the board can grade your full IBPS PO readiness.',
        ],
      };

      try {
        const db = getDb();
        await db.insert(interviewAttempts).values({
          userId: session.user.id,
          targetExam: profile.targetExam || 'IBPS PO',
          sessionMode: profile.sessionMode || (drillSeat ? 'drill' : 'full'),
          drillSeat: drillSeat ?? null,
          overallScore: zeroReport.overallScore,
          verdict: zeroReport.verdict,
          reportJson: zeroReport,
        });
      } catch (persistError) {
        console.warn('Best-effort zero-score interview attempt persistence failed:', persistError);
      }

      return NextResponse.json({
        success: true,
        report: zeroReport,
      });
    }

    // Server-managed key: atomically consume 1 pending evaluation granted by /api/token
    if (!customKey) {
      const db = getDb();
      const userId = session.user.id;
      const evalRows = await db
        .update(candidateProfiles)
        .set({
          pendingEvaluations: sql`${candidateProfiles.pendingEvaluations} - 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(candidateProfiles.userId, userId),
            gt(candidateProfiles.pendingEvaluations, 0)
          )
        )
        .returning({ pendingEvaluations: candidateProfiles.pendingEvaluations });

      if (evalRows.length === 0) {
        return NextResponse.json(
          {
            error:
              'No active interview session found to evaluate. Start an interview session first.',
            code: 'NO_ACTIVE_SESSION',
          },
          { status: 402 }
        );
      }
      consumedEvaluationUserId = userId;
    }

    const structuredExchangesText =
      exchanges.length > 0
        ? exchanges
            .map(
              (ex, idx) =>
                `Exchange ${idx + 1} (${ex.askedBy}${ex.seat ? `, Seat ${ex.seat}` : ''}):\n` +
                `  Panelist Question: ${ex.questionText}\n` +
                `  Candidate Verbatim Answer: ${
                  ex.candidateVerbatimAnswer || '[NO ANSWER PROVIDED BY CANDIDATE]'
                }`
            )
            .join('\n\n')
        : transcript.map((entry) => `[${entry.speakerName}]: ${entry.text}`).join('\n\n');

    const liveBenchmarksBlock = buildLiveBenchmarksBlock(dossier);
    const drillInstructions = drillSeat
      ? `\nFOCUSED SINGLE-SEAT DRILL MODE (Seat ${drillSeat} ONLY):
- Only grade these applicable categories: ${applicableCategories.join(', ')}.
- Any category NOT in that list MUST be scored 0 with a short note stating it was not assessed in this Seat ${drillSeat} drill.\n`
      : '';

    const evaluationPrompt = `
You are the Grand Assessment Committee of the Institute of Banking Personnel Selection (IBPS) and State Bank of India (SBI PO).
You are conducting a strict, rigorous, and constructive viva voce evaluation for a Probationary Officer candidate.
${liveBenchmarksBlock}
REFERENCE RBI & BANKING BENCHMARKS (Use ONLY to verify whether facts the candidate actually spoke are right or wrong; LIVE SESSION BENCHMARKS above supersede static rates if both exist):
\"\"\"
${RBI_FACTSHEET_TEXT}
\"\"\"

CANDIDATE DETAILED APPLICATION FORM (DAF) (Use ONLY as background context — NEVER pretend the candidate spoke DAF text unless they actually said it in their answers):
- Name: ${profile.name}
- Academic Degree: ${profile.degree} in ${profile.stream} (${profile.graduationYear})
- Hometown: ${profile.hometown}, ${profile.state}
- Career Status: ${profile.careerStatus} (Details: ${profile.gapOrWorkDetails})
- Target Exam: ${profile.targetExam}${profile.preferredBank ? ` | Preferred Bank: ${profile.preferredBank}` : ''}
- Stated Hobbies: ${profile.hobbies}
- Language Preference: ${profile.languagePref}
- Mode: ${profile.sessionMode}${drillSeat ? ` (Focused Drill: Seat ${drillSeat})` : ' (Full 4-Seat Board)'}
- Temperament: ${profile.boardTemperament || 'standard'}
${drillInstructions}
CANDIDATE PARTICIPATION SUMMARY:
- Total Panelist Questions Asked: ${totalExchanges}
- Questions Answered by Candidate: ${answeredExchanges}
- Total Candidate Words Spoken/Typed: ${totalCandidateWords}
- Average Words Per Answer: ${deliveryMetrics.avgWordsPerAnswer} (${deliveryMetrics.pacingLabel})

STRUCTURED INTERVIEW EXCHANGES (Evaluate ONLY against the Candidate Verbatim Answer shown below):
\"\"\"
${structuredExchangesText}
\"\"\"

${
  webcamSnapshots && webcamSnapshots.length > 0
    ? `NOTE: ${webcamSnapshots.length} webcam frame snapshot(s) of the candidate captured during the live viva are attached. Analyze posture, professional presence, eye gaze, camera framing, and grooming ONLY from what is visibly observable in those snapshots.`
    : `NOTE: No webcam video snapshots were provided. Do NOT fabricate visual observations; evaluate communication strictly based on what the candidate actually said.`
}

STRICT ANTI-HALLUCINATION & GROUNDED GRADING RULES (MANDATORY):
1. ZERO HALLUCINATION: Never attribute facts, figures (such as Repo rate, CRR, PSL targets, DBT, Lead Bank, or degree rationales), or polished answers from REFERENCE RBI & BANKING BENCHMARKS, the CANDIDATE DAF, or the panelist's question to the candidate unless the candidate explicitly spoke them in "Candidate Verbatim Answer".
2. UNANSWERED / WEAK ANSWERS: Any exchange marked "[NO ANSWER PROVIDED BY CANDIDATE]" MUST have "candidateAnswer": "(No response provided by candidate)" and "scoreOutOf10": 0. Brief, vague, off-topic, filler-only, or non-substantive answers MUST score 1 to 3 out of 10.
3. UNASKED / UNANSWERED CATEGORIES: If no questions were answered in a category's domain (e.g., Seat 2/3 for bankingAwareness, Seat 1 for personalProfileConviction, Seat 4 for situationalOfficerQualities), that category MUST score 0 (or be strictly proportional only to the questions actually answered in that category).
4. ONE-TO-ONE QUESTION CORRESPONDENCE: Populate "questionByQuestion" with one entry per Exchange listed in STRUCTURED INTERVIEW EXCHANGES, preserving the exact order and quoting/summarizing only what the candidate actually said.

SCORING CRITERIA (Total: 100 Marks):
1. Banking Awareness & RBI Guidelines (Max 30 Marks):
   - Strict factual grading against official rates, PSL categories (40%, 18% agri, 10% SMF, 7.5% micro, 12% weaker), NPA norms (90-day overdue, SMA stages, provisioning), DICGC (₹5L), and flagships (PMJDY, Mudra, APY) — ONLY credit what the candidate actually stated.
2. Profile & Degree Cross-Questioning Conviction (Max 25 Marks):
   - Ability to defend career choices, gap year justification, degree application to public sector banking, and knowledge of home district/state economy — ONLY credit what the candidate actually stated.
3. Situational Officer Qualities & Branch Leadership (Max 20 Marks):
   - Tact in dealing with irate rural farmers, refusing unlawful VIP pressures, staff coordination, handling branch cash/audit discrepancies, and customer service patience — ONLY credit what the candidate actually stated.
4. Honesty & Anti-Bluffing Integrity (Max 15 Marks):
   - Candidates who politely admit "I do not know right now" score well here, whereas bluffing or guessing wrong financial data is penalized. If the candidate barely spoke or gave mostly unanswered/off-topic responses, score proportionally low. List ANY invented facts or erroneous statistics under bluffsDetected.
5. Communication & Body Language (Max 10 Marks):
   - Clear articulation, active listening, polite prefixes ("Sir/Ma'am"), composure under cross-examination, and visual camera posture observations (if snapshots attached).

VERDICT RULES:
- 80-100: "Selected (High Merit)"
- 65-79: "Selected (Borderline)"
- 50-64: "Waitlisted"
- Below 50: "Needs Improvement"

OUTPUT SPECIFICATION:
Respond with STRICT, VALID JSON ONLY with NO surrounding markdown backticks.
The JSON must adhere to this exact schema:
{
  "overallScore": number (sum of the 5 category scores, integer 0-100),
  "verdict": "Selected (High Merit)" | "Selected (Borderline)" | "Waitlisted" | "Needs Improvement",
  "categoryScores": {
    "bankingAwareness": { "score": number (0-30), "max": 30, "note": string },
    "personalProfileConviction": { "score": number (0-25), "max": 25, "note": string },
    "situationalOfficerQualities": { "score": number (0-20), "max": 20, "note": string },
    "honestyAntiBluff": {
      "score": number (0-15),
      "max": 15,
      "note": string,
      "bluffsDetected": string[] (list of any factually incorrect claims or guessed figures made by candidate)
    },
    "communicationAndBodyLanguage": {
      "score": number (0-10),
      "max": 10,
      "note": string,
      "webcamObservations": string[] (3-4 grounded observations from snapshots/transcript; empty or honest note if absent)
    }
  },
  "questionByQuestion": [
    {
      "question": string (the question asked by the panelist),
      "askedBy": string (panelist name or title),
      "candidateAnswer": string (faithful summary of ONLY what the candidate said, or "(No response provided by candidate)"),
      "scoreOutOf10": number (0-10),
      "critique": string (honest, constructive feedback highlighting gaps, inaccuracies, or missing points),
      "idealModelAnswer": string (the gold-standard answer an elite PO candidate should have given)
    }
  ],
  "topStrengths": string[] (honest standout qualities actually demonstrated; if minimal participation, say so honestly),
  "actionItems": string[] (3-4 high-impact actionable improvements before the real exam)
}
`.trim();

    // Prepare multimodal content parts
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const contentParts: any[] = [];

    // Add up to 3 webcam snapshot images if provided
    if (webcamSnapshots && Array.isArray(webcamSnapshots)) {
      for (const snapshot of webcamSnapshots.slice(0, 3)) {
        if (typeof snapshot === 'string') {
          const match = snapshot.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
          if (match) {
            contentParts.push({
              inlineData: {
                mimeType: match[1],
                data: match[2],
              },
            });
          }
        }
      }
    }

    // Add prompt text part
    contentParts.push({
      text: evaluationPrompt,
    });

    const response = await client.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: contentParts,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.1,
      },
    });

    const rawText = response.text || '{}';
    let report: EvaluationReport;

    try {
      report = JSON.parse(cleanJsonString(rawText));
    } catch {
      const match = rawText.match(/\{[\s\S]*\}/);
      if (match) {
        report = JSON.parse(match[0]);
      } else {
        throw new Error('Unable to parse evaluation report JSON from Gemini response');
      }
    }

    // Post-process questionByQuestion strictly against structured exchanges
    const rawQuestions = Array.isArray(report.questionByQuestion) ? report.questionByQuestion : [];
    const alignedMatch = rawQuestions.length === exchanges.length;
    report.questionByQuestion = rawQuestions.map((q, idx) => {
      let score = Math.min(10, Math.max(0, Number(q.scoreOutOf10) || 0));
      let candidateAnswer = (q.candidateAnswer || '').trim();

      if (alignedMatch && !exchanges[idx]?.candidateVerbatimAnswer) {
        score = 0;
        candidateAnswer = '(No response provided by candidate)';
      } else if (
        !candidateAnswer ||
        /^(no response|candidate was silent|\(candidate was silent)/i.test(candidateAnswer)
      ) {
        score = 0;
        candidateAnswer = '(No response provided by candidate)';
      }

      return {
        ...q,
        candidateAnswer,
        scoreOutOf10: Math.round(score * 10) / 10,
      };
    });

    // Clamp individual category scores to [0, max] and mark N/A categories in drill mode
    const categoryCaps: Array<[CategoryKey, number]> = [
      ['bankingAwareness', CATEGORY_MAX.bankingAwareness],
      ['personalProfileConviction', CATEGORY_MAX.personalProfileConviction],
      ['situationalOfficerQualities', CATEGORY_MAX.situationalOfficerQualities],
      ['honestyAntiBluff', CATEGORY_MAX.honestyAntiBluff],
      ['communicationAndBodyLanguage', CATEGORY_MAX.communicationAndBodyLanguage],
    ];

    for (const [key, maxVal] of categoryCaps) {
      const cat = report.categoryScores?.[key];
      if (!cat) continue;
      if (!applicableSet.has(key)) {
        cat.score = 0;
        cat.notApplicable = true;
        cat.note = `Not assessed in this focused Seat ${drillSeat} drill.`;
      } else {
        cat.notApplicable = false;
        cat.score = Math.round(Math.min(maxVal, Math.max(0, Number(cat.score) || 0)));
      }
    }

    // Compute strict mathematical ceiling from actual question-by-question performance
    const expectedQuestions = drillSeat ? Math.max(totalExchanges, 2) : Math.max(totalExchanges, 4);
    const sumQuestionScores = report.questionByQuestion.reduce(
      (acc, q) => acc + (Number(q.scoreOutOf10) || 0),
      0
    );
    const maxPossibleQuestionScore = expectedQuestions * 10;
    const questionPerformanceRatio = Math.min(
      1,
      Math.max(0, sumQuestionScores / maxPossibleQuestionScore)
    );
    let maxAllowedOverall = Math.min(100, Math.round(questionPerformanceRatio * 100) + 5);
    if (totalCandidateWords < 15) {
      maxAllowedOverall = Math.min(maxAllowedOverall, 15);
    }

    const applicableMax = applicableCategories.reduce((acc, key) => acc + CATEGORY_MAX[key], 0);
    const applicableSum = applicableCategories.reduce(
      (acc, key) => acc + (report.categoryScores?.[key]?.score || 0),
      0
    );
    const normalizedPreScale =
      applicableMax > 0 ? Math.round((applicableSum / applicableMax) * 100) : 0;

    if (normalizedPreScale > maxAllowedOverall && applicableSum > 0) {
      const scale = maxAllowedOverall / normalizedPreScale;
      for (const key of applicableCategories) {
        const cat = report.categoryScores?.[key];
        if (cat) {
          cat.score = Math.floor(cat.score * scale);
        }
      }
    }

    // Recompute overallScore normalized to 0-100 across applicable categories and derive verdict deterministically
    const finalApplicableSum = applicableCategories.reduce(
      (acc, key) => acc + (report.categoryScores?.[key]?.score || 0),
      0
    );
    report.overallScore =
      applicableMax > 0
        ? Math.min(100, Math.max(0, Math.round((finalApplicableSum / applicableMax) * 100)))
        : 0;
    report.verdict = computeVerdict(report.overallScore);
    report.drillSeat = drillSeat;
    report.deliveryMetrics = deliveryMetrics;

    try {
      const db = getDb();
      const [insertedAttempt] = await db
        .insert(interviewAttempts)
        .values({
          userId: session.user.id,
          targetExam: profile.targetExam || 'IBPS PO',
          sessionMode: profile.sessionMode || (drillSeat ? 'drill' : 'full'),
          drillSeat: drillSeat ?? null,
          overallScore: report.overallScore,
          verdict: report.verdict,
          reportJson: report,
        })
        .returning({ id: interviewAttempts.id });

      const rawSessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          rawSessionId
        );
      if (isUuid) {
        const durationSec =
          typeof body.durationSec === 'number' &&
          Number.isFinite(body.durationSec) &&
          body.durationSec >= 0
            ? Math.round(body.durationSec)
            : null;
        await db
          .update(interviewSessions)
          .set({
            status: 'completed',
            endReason: 'evaluated',
            endedAt: new Date(),
            attemptId: insertedAttempt?.id ?? null,
            turnCount: transcript.length,
            durationSec,
          })
          .where(
            and(
              eq(interviewSessions.id, rawSessionId),
              eq(interviewSessions.userId, session.user.id)
            )
          );
      }

      try {
        await ensureFreeTrialClaimsTable();
        await db
          .update(freeTrialClaims)
          .set({
            status: 'evaluated',
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(freeTrialClaims.userId, session.user.id),
              eq(freeTrialClaims.status, 'attached')
            )
          );
      } catch (claimErr) {
        console.warn('Best-effort trial claim evaluated update failed:', claimErr);
      }
    } catch (persistError) {
      console.warn('Best-effort interview attempt persistence failed:', persistError);
    }

    return NextResponse.json({
      success: true,
      report,
    });
  } catch (error: unknown) {
    if (consumedEvaluationUserId) {
      try {
        const db = getDb();
        await db
          .update(candidateProfiles)
          .set({
            pendingEvaluations: sql`${candidateProfiles.pendingEvaluations} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(candidateProfiles.userId, consumedEvaluationUserId));
      } catch (refundErr) {
        console.error('Failed to refund pending evaluation after error:', refundErr);
      }
    }
    console.error('Error generating evaluation report:', error);
    const { status, body } = toSafeApiError(
      error,
      'Unable to generate your evaluation report right now. Please try again in a moment.'
    );
    return NextResponse.json(body, { status });
  }
}
