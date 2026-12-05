import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { and, eq, gt, isNull, or, sql } from 'drizzle-orm';
import { extractApiKeyFromRequest, resolveApiKey, toSafeApiError } from '@/lib/gemini-server';
import { PanelSeatId, ResolvedPanelistVoice } from '@/lib/types';
import {
  discoverIndianPanelistVoices,
  getFallbackPanelistVoices,
} from '@/lib/voices';
import { GoogleGenAI } from '@google/genai';
import { auth } from '@/lib/auth/server';
import { candidateProfiles, getDb, interviewSessions } from '@/db';
import {
  extractTrialHashes,
  findExistingFreeTrialClaim,
  readAnonSessionFromRequest,
  recordFreeTrialClaim,
  setAnonSessionCookie,
} from '@/lib/anon-session';

const DEFAULT_LIVE_MODEL = 'gemini-4-live';
const PREFERRED_LIVE_MODELS = [
  'gemini-4-live',
  'gemini-3.8-live',
  'gemini-2.5-flash-native-audio-preview-12-2025',
  'gemini-2.5-flash-native-audio-preview-09-2025',
  'gemini-3.1-flash-live-preview',
  'gemini-2.0-flash-live-001',
  'gemini-2.0-flash-exp',
];

const MODEL_CACHE_TTL_MS = 5 * 60 * 1000;
const cachedModelsResult = new Map<
  string,
  {
    liveModels: string[];
    preferredLiveModel: string;
    voices: Record<PanelSeatId, ResolvedPanelistVoice>;
    cachedAt: number;
  }
>();

interface TokenRequestBody {
  sessionMode?: 'drill' | 'full';
  drillSeat?: number | null;
}

async function discoverLiveModels(client: GoogleGenAI): Promise<string[]> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const listPromise = (async () => {
    const pager = await client.models.list();
    const found: string[] = [];
    for await (const m of pager) {
      const rawName = m.name || '';
      const cleanName = rawName.replace(/^models\//, '');
      const lowerName = cleanName.toLowerCase();
      if (lowerName.includes('translate') || lowerName.includes('transcribe')) {
        continue;
      }
      const modelObj = m as {
        supportedActions?: string[];
        supportedGenerationMethods?: string[];
      };
      const actions =
        modelObj.supportedActions || modelObj.supportedGenerationMethods || [];
      if (
        actions.includes('bidiGenerateContent') ||
        lowerName.includes('native-audio') ||
        lowerName.includes('flash-live') ||
        lowerName.endsWith('-live')
      ) {
        found.push(cleanName);
      }
    }
    return found;
  })();

  const timeoutPromise = new Promise<string[]>((_, reject) => {
    timer = setTimeout(() => reject(new Error('models.list timeout')), 3500);
  });

  try {
    return await Promise.race([listPromise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function resolveModelsAndVoices(apiKey: string, cacheKey: string) {
  let liveModels: string[] = [];
  let preferredLiveModel = DEFAULT_LIVE_MODEL;
  let voices: Record<PanelSeatId, ResolvedPanelistVoice> =
    getFallbackPanelistVoices();

  const cached = cachedModelsResult.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < MODEL_CACHE_TTL_MS) {
    return {
      liveModels: cached.liveModels,
      preferredLiveModel: cached.preferredLiveModel,
      voices: cached.voices,
    };
  }

  const client = new GoogleGenAI({
    apiKey,
    httpOptions: {
      apiVersion: apiKey.startsWith('auth_tokens/') ? 'v1alpha' : 'v1beta',
    },
  });

  const [modelsResult, voicesResult] = await Promise.allSettled([
    discoverLiveModels(client),
    discoverIndianPanelistVoices(client),
  ]);

  if (voicesResult.status === 'fulfilled') {
    voices = voicesResult.value;
  } else {
    console.warn(
      'Voice discovery failed, using classic fallback voices:',
      voicesResult.reason
    );
    voices = getFallbackPanelistVoices();
  }

  if (modelsResult.status === 'fulfilled' && modelsResult.value.length > 0) {
    liveModels = modelsResult.value;
    const matched = PREFERRED_LIVE_MODELS.find((pref) =>
      liveModels.includes(pref)
    );
    const nativeAudioFallback = liveModels.find((m) =>
      m.includes('native-audio')
    );
    preferredLiveModel = matched || nativeAudioFallback || liveModels[0];
    cachedModelsResult.set(cacheKey, {
      liveModels,
      preferredLiveModel,
      voices,
      cachedAt: Date.now(),
    });
  } else {
    if (modelsResult.status === 'rejected') {
      console.warn(
        'models.list check failed or timed out, using fallback live models:',
        modelsResult.reason
      );
    }
    liveModels = [DEFAULT_LIVE_MODEL, ...PREFERRED_LIVE_MODELS.slice(1)];
    preferredLiveModel = DEFAULT_LIVE_MODEL;
  }

  return { liveModels, preferredLiveModel, voices };
}

export async function POST(request: Request) {
  try {
    const { data: session } = await auth.getSession();
    const body = (await request.json().catch(() => ({}))) as TokenRequestBody;
    const drillSeat =
      typeof body.drillSeat === 'number' &&
      body.drillSeat >= 1 &&
      body.drillSeat <= 4
        ? body.drillSeat
        : null;
    const isDrill = body.sessionMode === 'drill' || drillSeat !== null;
    const isPaidSeatRequired = isDrill && drillSeat !== null && drillSeat !== 1;
    const customKey = extractApiKeyFromRequest(request);
    const { ipHash, deviceHash } = extractTrialHashes(request);
    const anonCookie = readAnonSessionFromRequest(request);

    // Anonymous free-trial flow (Seat 1 Chairman, up to 2 questions, no login required)
    if (!session?.user) {
      if (!isDrill || drillSeat !== 1) {
        return NextResponse.json(
          {
            error:
              'Free preview without sign-in is limited to 1 panelist (Chairman, Seat 1). Unlock all 4 panelists on Pricing or sign in.',
            code: 'PAID_SEAT_REQUIRED',
            requiredMode: isDrill ? 'drill' : 'full',
          },
          { status: 402 }
        );
      }

      if (customKey) {
        const apiKey = resolveApiKey(customKey);
        const { liveModels, preferredLiveModel, voices } =
          await resolveModelsAndVoices(apiKey, `custom:${apiKey}`);
        const anonId = anonCookie?.anonId || crypto.randomUUID();
        let byokSessionId: string | null = null;
        try {
          const db = getDb();
          const [createdSession] = await db
            .insert(interviewSessions)
            .values({
              userId: `anon:${anonId}`,
              sessionMode: 'drill',
              drillSeat: 1,
              model: preferredLiveModel,
              isByok: true,
              status: 'started',
            })
            .returning({ id: interviewSessions.id });
          byokSessionId = createdSession?.id ?? null;
        } catch (sessionErr) {
          console.warn('Best-effort anon BYOK session log insert failed:', sessionErr);
        }

        const res = NextResponse.json({
          token: apiKey,
          isEphemeral: false,
          model: preferredLiveModel,
          liveModels: liveModels.length > 0 ? liveModels : [DEFAULT_LIVE_MODEL],
          voices,
          expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
          freeScreening: true,
          isFreeTrial: true,
          maxQuestions: 2,
          sessionId: byokSessionId,
          sessionStartedAt: Date.now(),
        });
        setAnonSessionCookie(res, {
          anonId,
          trialUsed: true,
          sessionId: byokSessionId,
          evaluated: false,
          attachedUserId: null,
          issuedAt: Date.now(),
        });
        return res;
      }

      if (anonCookie?.trialUsed) {
        return NextResponse.json(
          {
            error:
              'You have already used your free mock interview with 1 panelist. Sign in with Google to view saved scorecards or unlock all 4 panelists (₹199).',
            code: 'FREE_TRIAL_USED',
            requiredMode: 'full',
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
              requiredMode: 'full',
            },
            { status: 402 }
          );
        }
      } catch (claimErr) {
        console.warn('Duplicate-trial claim check failed cleanly:', claimErr);
      }

      const apiKey = resolveApiKey(null);
      const expireTime = new Date(Date.now() + 20 * 60 * 1000).toISOString();
      const newSessionExpireTime = new Date(
        Date.now() + 15 * 60 * 1000
      ).toISOString();

      let ephemeralTokenName: string | undefined;
      try {
        const ephemeralClient = new GoogleGenAI({
          apiKey,
          httpOptions: { apiVersion: 'v1alpha' },
        });
        const authToken = await ephemeralClient.authTokens.create({
          config: {
            uses: 6,
            expireTime,
            newSessionExpireTime,
          },
        });
        ephemeralTokenName = authToken?.name;
        if (!ephemeralTokenName) {
          throw new Error('Empty ephemeral token returned by Gemini API');
        }
      } catch (mintErr) {
        console.error('Failed to mint anonymous ephemeral Gemini Live token:', mintErr);
        return NextResponse.json(
          {
            error:
              'Unable to mint a secure live session token right now. Please retry.',
          },
          { status: 502 }
        );
      }

      const { liveModels, preferredLiveModel, voices } =
        await resolveModelsAndVoices(apiKey, 'default');

      const anonId = anonCookie?.anonId || crypto.randomUUID();
      const db = getDb();
      let sessionId: string | null = null;
      try {
        const [createdSession] = await db
          .insert(interviewSessions)
          .values({
            userId: `anon:${anonId}`,
            sessionMode: 'drill',
            drillSeat: 1,
            model: preferredLiveModel,
            isByok: false,
            status: 'started',
          })
          .returning({ id: interviewSessions.id });
        sessionId = createdSession?.id ?? null;
      } catch (sessionErr) {
        console.warn('Best-effort anon session log insert failed:', sessionErr);
      }

      try {
        await recordFreeTrialClaim({
          anonId,
          ipHash,
          deviceHash,
          sessionId,
          status: 'started',
        });
      } catch (claimErr) {
        console.warn('Best-effort anon trial claim insert failed:', claimErr);
      }

      const response = NextResponse.json({
        token: ephemeralTokenName,
        isEphemeral: true,
        model: preferredLiveModel,
        liveModels: liveModels.length > 0 ? liveModels : [DEFAULT_LIVE_MODEL],
        voices,
        expiresAt: expireTime,
        freeScreening: true,
        isFreeTrial: true,
        maxQuestions: 2,
        sessionId,
        sessionStartedAt: Date.now(),
      });

      setAnonSessionCookie(response, {
        anonId,
        trialUsed: true,
        sessionId,
        evaluated: false,
        attachedUserId: null,
        issuedAt: Date.now(),
      });

      return response;
    }

    // Bring-Your-Own-Key: skip credit deduction and return the user's own key directly
    if (customKey) {
      const apiKey = resolveApiKey(customKey);
      const { liveModels, preferredLiveModel, voices } =
        await resolveModelsAndVoices(apiKey, `custom:${apiKey}`);

      let byokSessionId: string | null = null;
      try {
        const db = getDb();
        const [createdSession] = await db
          .insert(interviewSessions)
          .values({
            userId: session.user.id,
            sessionMode: isDrill ? 'drill' : 'full',
            drillSeat,
            model: preferredLiveModel,
            isByok: true,
            status: 'started',
          })
          .returning({ id: interviewSessions.id });
        byokSessionId = createdSession?.id ?? null;
      } catch (sessionErr) {
        console.warn('Best-effort BYOK session log insert failed:', sessionErr);
      }

      return NextResponse.json({
        token: apiKey,
        isEphemeral: false,
        model: preferredLiveModel,
        liveModels: liveModels.length > 0 ? liveModels : [DEFAULT_LIVE_MODEL],
        voices,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        sessionId: byokSessionId,
        sessionStartedAt: Date.now(),
      });
    }

    // Server-managed key: verify key exists, atomically consume 1 credit, and mint an ephemeral token
    const apiKey = resolveApiKey(null);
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

    // Enforce duplicate-trial protection across device/IP for unpaid accounts attempting a free drill
    if (isDrill && drillSeat === 1) {
      const [profileCheck] = await db
        .select({
          isPaid: candidateProfiles.isPaid,
          fullMockCredits: candidateProfiles.fullMockCredits,
        })
        .from(candidateProfiles)
        .where(eq(candidateProfiles.userId, userId))
        .limit(1);

      const userHasPaid = Boolean(
        profileCheck?.isPaid || (profileCheck?.fullMockCredits ?? 0) > 0
      );

      if (!userHasPaid) {
        if (anonCookie?.trialUsed && !anonCookie.attachedUserId) {
          return NextResponse.json(
            {
              error:
                'Your free mock interview with 1 panelist has already been used. Unlock all 4 panelists (₹199 Starter Pack) to continue.',
              code: 'FREE_TRIAL_USED',
              requiredMode: 'full',
            },
            { status: 402 }
          );
        }
        try {
          const existingClaim = await findExistingFreeTrialClaim({
            ipHash,
            deviceHash,
            userId,
          });
          if (existingClaim) {
            return NextResponse.json(
              {
                error:
                  'A free mock interview with 1 panelist has already been used on this account, device, or network. Unlock all 4 panelists (₹199 Starter Pack) to continue.',
                code: 'FREE_TRIAL_USED',
                requiredMode: 'full',
              },
              { status: 402 }
            );
          }
        } catch (claimErr) {
          console.warn('Signed-in duplicate-trial claim check failed:', claimErr);
        }
      }
    }

    const decrementedRows = isDrill
      ? await db
          .update(candidateProfiles)
          .set({
            drillCredits: sql`${candidateProfiles.drillCredits} - 1`,
            pendingEvaluations: sql`${candidateProfiles.pendingEvaluations} + 1`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(candidateProfiles.userId, userId),
              gt(candidateProfiles.drillCredits, 0),
              ...(isPaidSeatRequired
                ? [
                    or(
                      eq(candidateProfiles.isPaid, true),
                      gt(candidateProfiles.fullMockCredits, 0)
                    ),
                  ]
                : [])
            )
          )
          .returning({
            isPaid: candidateProfiles.isPaid,
            drillCredits: candidateProfiles.drillCredits,
            fullMockCredits: candidateProfiles.fullMockCredits,
            pendingEvaluations: candidateProfiles.pendingEvaluations,
          })
      : await db
          .update(candidateProfiles)
          .set({
            fullMockCredits: sql`${candidateProfiles.fullMockCredits} - 1`,
            pendingEvaluations: sql`${candidateProfiles.pendingEvaluations} + 1`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(candidateProfiles.userId, userId),
              gt(candidateProfiles.fullMockCredits, 0),
              or(
                isNull(candidateProfiles.creditsExpiresAt),
                gt(candidateProfiles.creditsExpiresAt, new Date())
              )
            )
          )
          .returning({
            isPaid: candidateProfiles.isPaid,
            drillCredits: candidateProfiles.drillCredits,
            fullMockCredits: candidateProfiles.fullMockCredits,
            pendingEvaluations: candidateProfiles.pendingEvaluations,
          });

    const updatedCredits = decrementedRows[0];
    if (!updatedCredits) {
      const [currentProfile] = await db
        .select({
          isPaid: candidateProfiles.isPaid,
          drillCredits: candidateProfiles.drillCredits,
          fullMockCredits: candidateProfiles.fullMockCredits,
        })
        .from(candidateProfiles)
        .where(eq(candidateProfiles.userId, userId))
        .limit(1);

      const hasPaidAccess = Boolean(
        currentProfile?.isPaid || (currentProfile?.fullMockCredits ?? 0) > 0
      );

      if (isPaidSeatRequired && !hasPaidAccess) {
        return NextResponse.json(
          {
            error:
              'The free mock interview with 1 panelist is limited to Seat 1 (Chairman). Upgrade on Pricing to unlock RBI, Economist, and HR specialist drills.',
            code: 'PAID_SEAT_REQUIRED',
            requiredMode: 'drill',
            credits: {
              drillCredits: currentProfile?.drillCredits ?? 0,
              fullMockCredits: currentProfile?.fullMockCredits ?? 0,
            },
          },
          { status: 402 }
        );
      }

      return NextResponse.json(
        {
          error: isDrill
            ? 'No screening drill credits remaining. Upgrade on Pricing to continue.'
            : 'No full 4-member board credits remaining. Get a Starter Pack or Board Pass on Pricing.',
          code: 'INSUFFICIENT_CREDITS',
          requiredMode: isDrill ? 'drill' : 'full',
          credits: {
            drillCredits: currentProfile?.drillCredits ?? 0,
            fullMockCredits: currentProfile?.fullMockCredits ?? 0,
          },
        },
        { status: 402 }
      );
    }

    const expireTime = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const newSessionExpireTime = new Date(
      Date.now() + 25 * 60 * 1000
    ).toISOString();

    let ephemeralTokenName: string | undefined;
    try {
      const ephemeralClient = new GoogleGenAI({
        apiKey,
        httpOptions: { apiVersion: 'v1alpha' },
      });
      const authToken = await ephemeralClient.authTokens.create({
        config: {
          uses: isDrill ? 8 : 16,
          expireTime,
          newSessionExpireTime,
        },
      });
      ephemeralTokenName = authToken?.name;
      if (!ephemeralTokenName) {
        throw new Error('Empty ephemeral token returned by Gemini API');
      }
    } catch (mintErr) {
      console.error('Failed to mint ephemeral Gemini Live token:', mintErr);
      try {
        if (isDrill) {
          await db
            .update(candidateProfiles)
            .set({
              drillCredits: sql`${candidateProfiles.drillCredits} + 1`,
              pendingEvaluations: sql`GREATEST(${candidateProfiles.pendingEvaluations} - 1, 0)`,
              updatedAt: new Date(),
            })
            .where(eq(candidateProfiles.userId, userId));
        } else {
          await db
            .update(candidateProfiles)
            .set({
              fullMockCredits: sql`${candidateProfiles.fullMockCredits} + 1`,
              pendingEvaluations: sql`GREATEST(${candidateProfiles.pendingEvaluations} - 1, 0)`,
              updatedAt: new Date(),
            })
            .where(eq(candidateProfiles.userId, userId));
        }
      } catch (refundErr) {
        console.error('Failed to refund credit after token mint failure:', refundErr);
      }
      return NextResponse.json(
        {
          error:
            'Unable to mint a secure live session token. Your credit was not deducted. Please retry.',
        },
        { status: 502 }
      );
    }

    const { liveModels, preferredLiveModel, voices } =
      await resolveModelsAndVoices(apiKey, 'default');

    const freeScreening = Boolean(
      isDrill &&
        drillSeat === 1 &&
        updatedCredits.fullMockCredits === 0 &&
        updatedCredits.isPaid === false
    );

    let sessionId: string | null = null;
    try {
      const [createdSession] = await db
        .insert(interviewSessions)
        .values({
          userId,
          sessionMode: isDrill ? 'drill' : 'full',
          drillSeat,
          model: preferredLiveModel,
          isByok: false,
          status: 'started',
        })
        .returning({ id: interviewSessions.id });
      sessionId = createdSession?.id ?? null;
    } catch (sessionErr) {
      console.warn('Best-effort session log insert failed:', sessionErr);
    }

    if (freeScreening) {
      try {
        await recordFreeTrialClaim({
          anonId: `user:${userId}`,
          ipHash,
          deviceHash,
          userId,
          sessionId,
          status: 'started',
        });
      } catch (claimErr) {
        console.warn('Best-effort signed-in trial claim insert failed:', claimErr);
      }
    }

    return NextResponse.json({
      token: ephemeralTokenName,
      isEphemeral: true,
      model: preferredLiveModel,
      liveModels: liveModels.length > 0 ? liveModels : [DEFAULT_LIVE_MODEL],
      voices,
      expiresAt: expireTime,
      freeScreening,
      isFreeTrial: freeScreening,
      maxQuestions: freeScreening ? 2 : undefined,
      sessionId,
      sessionStartedAt: Date.now(),
      creditsRemaining: {
        drillCredits: updatedCredits.drillCredits,
        fullMockCredits: updatedCredits.fullMockCredits,
      },
    });
  } catch (error: unknown) {
    console.error('Error issuing live session token:', error);
    const { status, body } = toSafeApiError(
      error,
      'Unable to start your live interview session right now. Please try again in a moment.'
    );
    return NextResponse.json(body, { status });
  }
}
