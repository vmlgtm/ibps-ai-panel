import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { and, eq, or, sql } from 'drizzle-orm';
import { extractApiKeyFromRequest, getGeminiClient, toSafeApiError } from '@/lib/gemini-server';
import { auth } from '@/lib/auth/server';
import { candidateProfiles, getDb } from '@/db';
import {
  extractTrialHashes,
  findExistingFreeTrialClaim,
  readAnonSessionFromRequest,
  setAnonSessionCookie,
} from '@/lib/anon-session';
import {
  CandidateProfile,
  CurrentAffairBrief,
  LiveRbiRates,
  PreferredBankBrief,
  PreInterviewDossier,
} from '@/lib/types';
import {
  DEFAULT_LIVE_RBI_RATES,
  formatRbiQuickRef,
} from '@/lib/rbi-factsheet';
import { pickSessionAngles } from '@/lib/question-memory';

const anonDossierCounts = new Map<string, number>();

interface DossierRequestBody {
  action?: 'generate_dossier' | 'parse_resume';
  profile?: CandidateProfile;
  resumeText?: string;
  pastQuestions?: string[];
  roundNumber?: number;
  weaknessFocus?: string[];
}

interface GroundingSource {
  title?: string;
  uri?: string;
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

function extractGroundingSources(response: unknown): GroundingSource[] {
  try {
    const resp = response as {
      candidates?: Array<{
        groundingMetadata?: {
          groundingChunks?: Array<{
            web?: { title?: string; uri?: string };
          }>;
        };
      }>;
    };
    const chunks = resp?.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (!Array.isArray(chunks)) return [];
    const seen = new Set<string>();
    const sources: GroundingSource[] = [];
    for (const chunk of chunks) {
      const uri = chunk?.web?.uri?.trim();
      const title = chunk?.web?.title?.trim();
      if (uri && !seen.has(uri)) {
        seen.add(uri);
        sources.push({ title: title || 'Verified Web Source', uri });
      }
    }
    return sources;
  } catch {
    return [];
  }
}

function matchSourceForTopic(
  brief: Partial<CurrentAffairBrief>,
  sources: GroundingSource[],
  fallbackIdx: number
): GroundingSource | undefined {
  if (sources.length === 0) return undefined;
  const haystack = `${brief.headline || ''} ${(brief.verifiedFacts || []).join(' ')}`.toLowerCase();
  const keywords = haystack
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !['with', 'that', 'this', 'from', 'india', 'indian', 'bank', 'recent'].includes(w));

  let best: GroundingSource | undefined;
  let bestScore = 0;
  for (const src of sources) {
    const titleLower = `${src.title || ''} ${src.uri || ''}`.toLowerCase();
    let score = 0;
    for (const kw of keywords) {
      if (titleLower.includes(kw)) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      best = src;
    }
  }
  return bestScore > 0 ? best : sources[fallbackIdx % sources.length];
}

function parseDossierJson(raw: string): Record<string, unknown> {
  const cleaned = cleanJsonString(raw);
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      return JSON.parse(match[0]) as Record<string, unknown>;
    }
    throw new Error('Could not parse dossier JSON from Gemini response');
  }
}

function normalizeLiveRbiRates(raw: unknown, fallbackLabel: string): LiveRbiRates {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_LIVE_RBI_RATES, asOf: fallbackLabel };
  }
  const obj = raw as Record<string, unknown>;
  const pickStr = (val: unknown, def: string) =>
    typeof val === 'string' && val.trim().length > 0 ? val.trim() : def;
  return {
    asOf: pickStr(obj.asOf, fallbackLabel),
    repoRate: pickStr(obj.repoRate, DEFAULT_LIVE_RBI_RATES.repoRate),
    sdfRate: pickStr(obj.sdfRate, DEFAULT_LIVE_RBI_RATES.sdfRate),
    msfRate: pickStr(obj.msfRate, DEFAULT_LIVE_RBI_RATES.msfRate),
    bankRate: pickStr(obj.bankRate, DEFAULT_LIVE_RBI_RATES.bankRate),
    crr: pickStr(obj.crr, DEFAULT_LIVE_RBI_RATES.crr),
    slr: pickStr(obj.slr, DEFAULT_LIVE_RBI_RATES.slr),
    mpcStance: typeof obj.mpcStance === 'string' && obj.mpcStance.trim() ? obj.mpcStance.trim() : undefined,
  };
}

function normalizeCurrentAffairs(
  raw: unknown,
  isLiveGrounded: boolean,
  sources: GroundingSource[]
): CurrentAffairBrief[] {
  if (!Array.isArray(raw)) return [];
  const validCategories = new Set(['rbi_banking', 'macro_policy', 'state_local', 'domain_linked']);
  const results: CurrentAffairBrief[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const headline = typeof obj.headline === 'string' ? obj.headline.trim() : '';
    const questionHook = typeof obj.questionHook === 'string' ? obj.questionHook.trim() : '';
    if (!headline || !questionHook) continue;

    const categoryRaw = typeof obj.category === 'string' ? obj.category.trim() : 'rbi_banking';
    const category = (
      validCategories.has(categoryRaw) ? categoryRaw : 'rbi_banking'
    ) as CurrentAffairBrief['category'];

    const targetNum = Number(obj.targetSeat);
    const targetSeat: 1 | 2 | 3 =
      targetNum === 1 || targetNum === 2 || targetNum === 3
        ? targetNum
        : category === 'state_local'
        ? 1
        : category === 'rbi_banking'
        ? 2
        : 3;

    const verifiedFacts = Array.isArray(obj.verifiedFacts)
      ? obj.verifiedFacts
          .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
          .map((f) => f.trim())
          .slice(0, 3)
      : [];

    const dateWindow = isLiveGrounded
      ? typeof obj.dateWindow === 'string' && obj.dateWindow.trim()
        ? obj.dateWindow.trim()
        : 'Last 60 Days'
      : 'Recent Structural Trend';

    const matchedSource = isLiveGrounded ? matchSourceForTopic({ headline, verifiedFacts }, sources, i) : undefined;

    results.push({
      headline,
      dateWindow,
      category,
      verifiedFacts: verifiedFacts.length > 0 ? verifiedFacts : [headline],
      questionHook,
      targetSeat,
      ...(matchedSource ? { sourceTitle: matchedSource.title, sourceUrl: matchedSource.uri } : {}),
    });
  }

  return results.slice(0, 4);
}

function normalizePreferredBankBrief(
  raw: unknown,
  effectiveBankName: string
): PreferredBankBrief | null {
  if (!effectiveBankName) return null;
  if (!raw || typeof raw !== 'object') {
    return {
      bankName: effectiveBankName,
      headquarters: 'Mumbai / New Delhi (verify official HQ)',
      mdAndCeo: 'Current incumbent MD & CEO',
      tagline: 'Public Sector Banking Institution',
      recentHighlights: [
        `Focus on retail, MSME & agriculture credit growth and digital banking adoption at ${effectiveBankName}.`,
      ],
    };
  }
  const obj = raw as Record<string, unknown>;
  const pickStr = (val: unknown, def: string) =>
    typeof val === 'string' && val.trim().length > 0 ? val.trim() : def;
  const highlights = Array.isArray(obj.recentHighlights)
    ? obj.recentHighlights
        .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
        .map((h) => h.trim())
        .slice(0, 2)
    : [];
  return {
    bankName: pickStr(obj.bankName, effectiveBankName),
    headquarters: pickStr(obj.headquarters, 'India'),
    mdAndCeo: pickStr(obj.mdAndCeo, 'Current MD & CEO'),
    tagline: pickStr(obj.tagline, 'Public Sector Bank'),
    recentHighlights: highlights,
  };
}

export async function POST(request: Request) {
  try {
    const { data: session } = await auth.getSession();
    const customKey = extractApiKeyFromRequest(request);
    const { client } = getGeminiClient(customKey);
    const body: DossierRequestBody = await request.json();
    const anonCookie = !session?.user ? readAnonSessionFromRequest(request) : null;
    const { ipHash, deviceHash } = extractTrialHashes(request);
    let anonIdToSet: string | null = null;

    const isResumeParse =
      body.action === 'parse_resume' || (Boolean(body.resumeText) && !body.profile);

    if (isResumeParse) {
      if (!body.resumeText?.trim()) {
        return NextResponse.json({ error: 'resumeText is required for parsing' }, { status: 400 });
      }
    } else if (!body.profile) {
      return NextResponse.json({ error: 'Candidate profile is required' }, { status: 400 });
    }

    // Server-managed key: enforce credit eligibility and per-user daily preparation cap
    if (!customKey) {
      if (!session?.user) {
        if (!isResumeParse) {
          const drillSeat = body.profile?.drillSeat ?? null;
          if (drillSeat !== 1) {
            return NextResponse.json(
              {
                error:
                  'Free preview without sign-in is a 1-panelist mock interview with the Chairman (Seat 1). Try Seat 1 free, sign in, or unlock all 4 panelists on Pricing.',
                code: 'PAID_SEAT_REQUIRED',
              },
              { status: 402 }
            );
          }
        }

        if (anonCookie?.trialUsed) {
          return NextResponse.json(
            {
              error:
                'Your free mock interview with 1 panelist has already been used. Sign in with Google or unlock all 4 panelists (₹199 Starter Pack) to continue.',
              code: 'FREE_TRIAL_USED',
            },
            { status: 402 }
          );
        }

        try {
          const existingClaim = await findExistingFreeTrialClaim({
            anonId: anonCookie?.anonId,
            ipHash,
            deviceHash,
          });
          if (existingClaim) {
            return NextResponse.json(
              {
                error:
                  'A free mock interview with 1 panelist has already been used from this device or network. Unlock all 4 panelists (₹199 Starter Pack) to continue.',
                code: 'FREE_TRIAL_USED',
              },
              { status: 402 }
            );
          }
        } catch (claimErr) {
          console.warn('Anon dossier claim check failed cleanly:', claimErr);
        }

        const todayWindow = new Date().toISOString().slice(0, 10);
        const anonId = anonCookie?.anonId || crypto.randomUUID();
        if (!anonCookie) {
          anonIdToSet = anonId;
        }
        const rateKey = `${todayWindow}:${ipHash || deviceHash || anonId}`;
        const prevCalls = anonDossierCounts.get(rateKey) || 0;
        if (prevCalls >= 5) {
          return NextResponse.json(
            {
              error:
                'Daily preparation limit reached. Sign in with Google or try again tomorrow.',
              code: 'DAILY_LIMIT_REACHED',
            },
            { status: 429 }
          );
        }
        anonDossierCounts.set(rateKey, prevCalls + 1);
      } else {
        const db = getDb();
        const userId = session.user.id;

        await db
          .insert(candidateProfiles)
          .values({
            userId,
            fullName: session.user.name || null,
            isPaid: false,
            drillCredits: 1,
            fullMockCredits: 0,
          })
          .onConflictDoNothing({ target: candidateProfiles.userId });

        const [account] = await db
          .select({
            isPaid: candidateProfiles.isPaid,
            drillCredits: candidateProfiles.drillCredits,
            fullMockCredits: candidateProfiles.fullMockCredits,
            creditsExpiresAt: candidateProfiles.creditsExpiresAt,
          })
          .from(candidateProfiles)
          .where(eq(candidateProfiles.userId, userId))
          .limit(1);

        const hasValidFullCredits =
          (account?.fullMockCredits ?? 0) > 0 &&
          (!account?.creditsExpiresAt || account.creditsExpiresAt > new Date());
        const hasDrillCredits = (account?.drillCredits ?? 0) > 0;
        const hasPaidAccess = Boolean(account?.isPaid || hasValidFullCredits);

        if (isResumeParse) {
          if (!hasDrillCredits && !hasValidFullCredits) {
            return NextResponse.json(
              {
                error: 'No practice credits remaining. Upgrade on Pricing to continue.',
                code: 'INSUFFICIENT_CREDITS',
              },
              { status: 402 }
            );
          }
        } else {
          const drillSeat = body.profile?.drillSeat ?? null;
          if (!drillSeat) {
            if (!hasValidFullCredits) {
              return NextResponse.json(
                {
                  error:
                    'No full 4-member board credits remaining. Select Seat 1 (Chairman) for your free mock interview with 1 panelist or upgrade on Pricing.',
                  code: 'INSUFFICIENT_CREDITS',
                },
                { status: 402 }
              );
            }
          } else if (drillSeat !== 1) {
            if (!hasPaidAccess) {
              return NextResponse.json(
                {
                  error:
                    'The free mock interview with 1 panelist is limited to Seat 1 (Chairman). Upgrade on Pricing to unlock other seats.',
                  code: 'PAID_SEAT_REQUIRED',
                },
                { status: 402 }
              );
            }
            if (!hasDrillCredits) {
              return NextResponse.json(
                {
                  error: 'No screening drill credits remaining. Upgrade on Pricing to continue.',
                  code: 'INSUFFICIENT_CREDITS',
                },
                { status: 402 }
              );
            }
          } else if (!hasDrillCredits) {
            return NextResponse.json(
              {
                error: 'Your free mock interview with 1 panelist credit has been used. Upgrade on Pricing to continue.',
                code: 'INSUFFICIENT_CREDITS',
              },
              { status: 402 }
            );
          }
        }

        const todayWindow = new Date().toISOString().slice(0, 10);
        const dailyLimit = hasPaidAccess ? 25 : 3;

        const rateRows = await db
          .update(candidateProfiles)
          .set({
            dossierCallsToday: sql`CASE WHEN ${candidateProfiles.dossierWindowDate} = ${todayWindow} THEN ${candidateProfiles.dossierCallsToday} + 1 ELSE 1 END`,
            dossierWindowDate: todayWindow,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(candidateProfiles.userId, userId),
              or(
                sql`${candidateProfiles.dossierWindowDate} IS DISTINCT FROM ${todayWindow}`,
                sql`${candidateProfiles.dossierCallsToday} < ${dailyLimit}`
              )
            )
          )
          .returning({ dossierCallsToday: candidateProfiles.dossierCallsToday });

        if (rateRows.length === 0) {
          return NextResponse.json(
            {
              error:
                'Daily preparation limit reached. Please try again tomorrow or upgrade your pack.',
              code: 'DAILY_LIMIT_REACHED',
            },
            { status: 429 }
          );
        }
      }
    }

    // 1. Resume Parsing Action (auto-fill DAF from pasted or uploaded resume)
    if (isResumeParse && body.resumeText) {

      const prompt = `
You are an expert HR Analyst for the Institute of Banking Personnel Selection (IBPS / SBI PO).
Analyze the candidate's resume/CV text provided below and extract biographical & educational fields
to auto-fill the Detailed Application Form (DAF).

Output ONLY valid, parseable JSON with NO markdown formatting, matching this schema:
{
  "name": string (full name or ""),
  "degree": string (e.g. "B.Tech", "B.Com", "B.Sc", "B.A", "MBA"),
  "stream": string (e.g. "Computer Science", "Finance", "Mechanical Engineering", "Agriculture"),
  "graduationYear": string (e.g. "2024"),
  "hometown": string (city or district if found, else ""),
  "state": string (Indian state if found, else ""),
  "careerStatus": "fresher" | "gap" | "working",
  "gapOrWorkDetails": string (brief description of work experience or reason for study gap),
  "hobbies": string (hobbies/interests listed or inferred),
  "targetExam": "IBPS PO" | "SBI PO",
  "resumeHighlights": string (3-4 crisp bullet points highlighting academic achievements, leadership, fintech/banking projects, or work impact)
}

Resume text:
"""
${body.resumeText.slice(0, 10000)}
"""
`.trim();

      const response = await client.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      });

      const text = response.text || '{}';
      const parsed = JSON.parse(cleanJsonString(text));

      const res = NextResponse.json({
        success: true,
        extractedProfile: parsed,
        resumeHighlights: parsed.resumeHighlights || '',
      });
      if (anonIdToSet) {
        setAnonSessionCookie(res, {
          anonId: anonIdToSet,
          trialUsed: false,
          sessionId: null,
          evaluated: false,
          attachedUserId: null,
          issuedAt: Date.now(),
        });
      }
      return res;
    }

    // 2. Pre-Interview Dossier Generation
    const profile = body.profile!;

    const roundNumber =
      typeof body.roundNumber === 'number' && body.roundNumber > 0 ? body.roundNumber : 1;
    const pastQuestions = Array.isArray(body.pastQuestions)
      ? body.pastQuestions.filter((q) => typeof q === 'string' && q.trim().length > 0)
      : [];
    const weaknessFocus = Array.isArray(body.weaknessFocus)
      ? body.weaknessFocus.filter((w) => typeof w === 'string' && w.trim().length > 0).slice(0, 4)
      : [];
    const seatAngles = pickSessionAngles(roundNumber);
    const temperature = roundNumber > 1 ? 0.65 : 0.3;

    const todayIso = new Date().toISOString().slice(0, 10);
    const currentMonthYear = new Date().toLocaleString('en-IN', {
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });
    const includeCurrentAffairs = profile.includeCurrentAffairs !== false;
    const effectivePreferredBank =
      profile.preferredBank?.trim() ||
      (profile.targetExam === 'SBI PO' ? 'State Bank of India' : '');

    const pastQuestionsBlock =
      pastQuestions.length > 0
        ? `\nPREVIOUSLY ASKED QUESTIONS & TOPICS IN PAST SESSIONS (STRICTLY DO NOT REPEAT THESE; GENERATE COMPLETELY FRESH ANGLES):\n${pastQuestions
            .slice(-15)
            .map((q, idx) => `${idx + 1}. ${q}`)
            .join('\n')}\n`
        : '';

    const weaknessBlock =
      weaknessFocus.length > 0
        ? `\nADAPTIVE CANDIDATE WEAKNESS FOCUS (Prioritize probing these areas to help the candidate improve):\n${weaknessFocus
            .map((w, idx) => `${idx + 1}. ${w}`)
            .join('\n')}\n`
        : '';

    const dossierPrompt = `
You are the Chief Interview Coordinator for the IBPS / SBI PO Interview Board.
Current Date: ${todayIso} (${currentMonthYear}).
Prepare a sharp, live-grounded Pre-Interview Briefing Dossier for the 4-member expert panel
interviewing the following candidate:

Candidate Name: ${profile.name}
Degree & Stream: ${profile.degree} in ${profile.stream} (${profile.graduationYear})
Hometown & State: ${profile.hometown}, ${profile.state}
Career Status: ${profile.careerStatus} (${profile.gapOrWorkDetails})
Hobbies & Interests: ${profile.hobbies}
Target Examination: ${profile.targetExam}
Preferred Bank: ${effectivePreferredBank || 'Not specified'}
Include Live Current Affairs: ${includeCurrentAffairs ? 'YES' : 'NO'}
Resume Highlights: ${profile.resumeHighlights || 'None specified'}
Round Number: ${roundNumber}
${pastQuestionsBlock}${weaknessBlock}
Generate the dossier in STRICT JSON format with NO markdown wrapping, matching this exact structure:
{
  "hometownFacts": [
    "3 specific, authentic economic, agricultural, industrial, GI-tag, or cultural facts about ${profile.hometown}, ${profile.state} that an IBPS panelist would ask about"
  ],
  "degreeCrossQuestions": [
    "3 sharp IBPS panel questions linking the candidate's degree (${profile.degree} in ${profile.stream}) and background to commercial banking, credit risk appraisal, digital banking / cyber fraud, or rural branch management"
  ],
  "currentBankingTopics": [
    "3 current Indian banking / RBI / regulatory topics relevant as of ${currentMonthYear}"
  ],
  "liveRbiRates": {
    "asOf": "e.g. ${currentMonthYear} MPC",
    "repoRate": "exact current RBI Repo Rate with %",
    "sdfRate": "exact current SDF rate with %",
    "msfRate": "exact current MSF rate with %",
    "bankRate": "exact current Bank Rate with %",
    "crr": "exact current CRR with %",
    "slr": "exact current SLR with %",
    "mpcStance": "current MPC policy stance (e.g. Neutral / Accommodative / Withdrawal of accommodation)"
  },
  "currentAffairs": ${
    includeCurrentAffairs
      ? `[
    {
      "headline": "Concise factual headline from the last 30-90 days as of ${todayIso}",
      "dateWindow": "Month Year or Last 30/60/90 days",
      "category": "rbi_banking | macro_policy | state_local | domain_linked",
      "verifiedFacts": ["2-3 crisp verified factual bullets (numbers, circular/policy name, impact) the panelist & evaluator share"],
      "questionHook": "One crisp, natural oral interview question",
      "targetSeat": 2
    }
  ]`
      : '[]'
  },
  "preferredBankBrief": ${
    effectivePreferredBank
      ? `{
    "bankName": "${effectivePreferredBank}",
    "headquarters": "City",
    "mdAndCeo": "Current MD & CEO (or Chairman for SBI) verified as of ${currentMonthYear}",
    "tagline": "Official bank tagline",
    "recentHighlights": ["2 crisp verified facts/initiatives/recent financial highlights of ${effectivePreferredBank}"]
  }`
      : 'null'
  }
}

${
  includeCurrentAffairs
    ? `For "currentAffairs", provide 3 to 4 distinct items covering:
1. "rbi_banking" (targetSeat: 2): Latest RBI MPC decision, regulatory circular, UPI/NPCI update, or PSU banking sector news from the last 30-90 days.
2. "macro_policy" (targetSeat: 3): Recent Indian CPI inflation, GDP print, Union Budget / fiscal policy, or trade/rupee development.
3. "state_local" (targetSeat: 1): Recent economic, agricultural, industrial, or banking/infrastructure development in ${profile.state} or ${profile.hometown}.
4. "domain_linked" (targetSeat: 3): Recent policy, tech, or economic news linking "${profile.stream}" to banking or the Indian economy.`
    : 'Keep "currentAffairs" as an empty array [].'
}

Ensure all facts, policy rates, and bank leadership names are accurate as of ${todayIso} and directly usable during the viva voce.
`.trim();

    let rawText: string | null = null;
    let parsedDossierData: Record<string, unknown> | null = null;
    let isLiveGrounded = false;
    let groundingSources: GroundingSource[] = [];

    // Try first with Google Search grounding for real-time verification of current affairs, RBI rates, & bank leadership
    try {
      const groundedResponse = await client.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: dossierPrompt,
        config: {
          tools: [{ googleSearch: {} }],
          temperature,
        },
      });
      rawText = groundedResponse.text || null;
      if (rawText) {
        parsedDossierData = parseDossierJson(rawText);
        groundingSources = extractGroundingSources(groundedResponse);
        isLiveGrounded = true;
      }
    } catch (groundingError) {
      console.warn(
        'Google Search grounding unavailable, restricted, or unparseable; falling back to standard gemini-3.8-flash:',
        groundingError instanceof Error ? groundingError.message : groundingError
      );
      rawText = null;
      parsedDossierData = null;
      isLiveGrounded = false;
    }

    // Fallback if search-grounded call failed or returned invalid JSON
    if (!parsedDossierData) {
      const fallbackResponse = await client.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: dossierPrompt,
        config: {
          responseMimeType: 'application/json',
          temperature,
        },
      });
      rawText = fallbackResponse.text || '{}';
      parsedDossierData = parseDossierJson(rawText);
      isLiveGrounded = false;
    }

    const hometownFacts = Array.isArray(parsedDossierData.hometownFacts)
      ? parsedDossierData.hometownFacts.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];
    const degreeCrossQuestions = Array.isArray(parsedDossierData.degreeCrossQuestions)
      ? parsedDossierData.degreeCrossQuestions.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];
    const currentBankingTopics = Array.isArray(parsedDossierData.currentBankingTopics)
      ? parsedDossierData.currentBankingTopics.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];

    const liveRbiRates = isLiveGrounded
      ? normalizeLiveRbiRates(parsedDossierData.liveRbiRates, `${currentMonthYear} Live`)
      : { ...DEFAULT_LIVE_RBI_RATES };

    const currentAffairs = includeCurrentAffairs
      ? normalizeCurrentAffairs(parsedDossierData.currentAffairs, isLiveGrounded, groundingSources)
      : [];

    const preferredBankBrief = normalizePreferredBankBrief(
      parsedDossierData.preferredBankBrief,
      effectivePreferredBank
    );

    const dossier: PreInterviewDossier = {
      hometownFacts:
        hometownFacts.length > 0
          ? hometownFacts
          : [
              `${profile.hometown} is a prominent commercial and agrarian center in ${profile.state}.`,
              `Local branches handle significant Priority Sector Lending (PSL) credit for agriculture and micro-enterprises.`,
              `Key regional banking institutions include lead banks coordinating the State Level Bankers' Committee (SLBC).`,
            ],
      degreeCrossQuestions:
        degreeCrossQuestions.length > 0
          ? degreeCrossQuestions
          : [
              `How can your background in ${profile.stream} be leveraged to improve retail lending or digital transaction security in a public sector branch?`,
              `As a ${profile.degree} graduate, how would you evaluate creditworthiness and cash flow for an SME customer without relying solely on audited balance sheets?`,
              `Given your preparation gap (${profile.gapOrWorkDetails}), how will you handle the high pressure and customer footfall of a rural or semi-urban branch?`,
            ],
      currentBankingTopics:
        currentBankingTopics.length > 0
          ? currentBankingTopics
          : [
              'RBI Expected Credit Loss (ECL) provisioning framework vs incurred loss approach.',
              'Digital Lending Guidelines & Default Loss Guarantee (DLG) in fintech partnerships.',
              'Priority Sector Lending (PSL) targets: 40% ANBC, including 18% agriculture and 7.5% micro-enterprises.',
            ],
      rbiQuickRef: formatRbiQuickRef(liveRbiRates),
      roundNumber,
      avoidedQuestions: pastQuestions.slice(-15),
      seatAngles,
      isLiveGrounded,
      generatedAt: todayIso,
      liveRbiRates,
      currentAffairs,
      preferredBankBrief,
      weaknessFocus,
    };

    const res = NextResponse.json({
      success: true,
      dossier,
    });
    if (anonIdToSet) {
      setAnonSessionCookie(res, {
        anonId: anonIdToSet,
        trialUsed: false,
        sessionId: null,
        evaluated: false,
        attachedUserId: null,
        issuedAt: Date.now(),
      });
    }
    return res;
  } catch (error: unknown) {
    console.error('Error generating dossier:', error);
    const { status, body } = toSafeApiError(
      error,
      'Unable to prepare your interview session right now. Please try again in a moment.'
    );
    return NextResponse.json(body, { status });
  }
}
