import { and, eq, sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import {
  candidateProfiles,
  freeTrialClaims,
  getDb,
  interviewSessions,
} from '@/db';
import { auth } from '@/lib/auth/server';
import {
  ensureFreeTrialClaimsTable,
  extractTrialHashes,
  readAnonSessionFromRequest,
  setAnonSessionCookie,
} from '@/lib/anon-session';

interface AttachBody {
  profile?: {
    name?: string;
    degree?: string;
    stream?: string;
    graduationYear?: string;
    hometown?: string;
    state?: string;
    targetExam?: string;
    preferredBank?: string;
    careerStatus?: string;
    gapOrWorkDetails?: string;
    hobbies?: string;
  };
}

function cleanStr(val: unknown, maxLen = 120): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : undefined;
}

export async function POST(request: Request) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const anonCookie = readAnonSessionFromRequest(request);
    if (!anonCookie) {
      return NextResponse.json({ ok: true, attached: false });
    }

    const userId = session.user.id;
    if (anonCookie.attachedUserId === userId) {
      return NextResponse.json({ ok: true, attached: false, alreadyAttached: true });
    }

    await ensureFreeTrialClaimsTable();
    const db = getDb();
    const { ipHash, deviceHash } = extractTrialHashes(request);
    const body = (await request.json().catch(() => ({}))) as AttachBody;

    await db
      .insert(candidateProfiles)
      .values({
        userId,
        fullName: session.user.name || cleanStr(body.profile?.name, 120) || null,
        drillCredits: 1,
        fullMockCredits: 0,
      })
      .onConflictDoNothing({ target: candidateProfiles.userId });

    const [existingProfile] = await db
      .select()
      .from(candidateProfiles)
      .where(eq(candidateProfiles.userId, userId))
      .limit(1);

    const [claim] = await db
      .select()
      .from(freeTrialClaims)
      .where(eq(freeTrialClaims.anonId, anonCookie.anonId))
      .limit(1);

    // Reassign any anonymous interview sessions from this browser to the signed-in user
    await db
      .update(interviewSessions)
      .set({ userId })
      .where(eq(interviewSessions.userId, `anon:${anonCookie.anonId}`));

    const shouldConsumeTrialAndGrantEval =
      anonCookie.trialUsed &&
      !anonCookie.evaluated &&
      (!claim || claim.status === 'started');

    const profileUpdates: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (shouldConsumeTrialAndGrantEval) {
      profileUpdates.drillCredits = sql`GREATEST(${candidateProfiles.drillCredits} - 1, 0)`;
      profileUpdates.pendingEvaluations = sql`${candidateProfiles.pendingEvaluations} + 1`;
    }

    // Backfill empty DAF fields on newly created or incomplete profiles
    if (body.profile && existingProfile) {
      const p = body.profile;
      const nameVal = cleanStr(p.name, 120);
      const degreeVal = cleanStr(p.degree, 80);
      const streamVal = cleanStr(p.stream, 120);
      const gradVal = cleanStr(p.graduationYear, 16);
      const hometownVal = cleanStr(p.hometown, 120);
      const stateVal = cleanStr(p.state, 80);
      const bankVal = cleanStr(p.preferredBank, 120);
      const gapVal = cleanStr(p.gapOrWorkDetails, 300);
      const hobbiesVal = cleanStr(p.hobbies, 300);

      if (!existingProfile.fullName && nameVal && nameVal !== 'Candidate') {
        profileUpdates.fullName = nameVal;
      }
      if (!existingProfile.degree && degreeVal) profileUpdates.degree = degreeVal;
      if (!existingProfile.stream && streamVal) profileUpdates.stream = streamVal;
      if (!existingProfile.graduationYear && gradVal) profileUpdates.graduationYear = gradVal;
      if (!existingProfile.hometown && hometownVal) profileUpdates.hometown = hometownVal;
      if (!existingProfile.state && stateVal) profileUpdates.state = stateVal;
      if (!existingProfile.preferredBank && bankVal) profileUpdates.preferredBank = bankVal;
      if (!existingProfile.gapOrWorkDetails && gapVal) profileUpdates.gapOrWorkDetails = gapVal;
      if (!existingProfile.hobbies && hobbiesVal) profileUpdates.hobbies = hobbiesVal;
      if (p.targetExam === 'SBI PO' || p.targetExam === 'IBPS PO') {
        profileUpdates.targetExam = p.targetExam;
      }
    }

    await db
      .update(candidateProfiles)
      .set(profileUpdates)
      .where(eq(candidateProfiles.userId, userId));

    if (claim) {
      await db
        .update(freeTrialClaims)
        .set({
          userId,
          status: shouldConsumeTrialAndGrantEval ? 'attached' : claim.status,
          ipHash: claim.ipHash ?? ipHash,
          deviceHash: claim.deviceHash ?? deviceHash,
          updatedAt: new Date(),
        })
        .where(and(eq(freeTrialClaims.id, claim.id)));
    } else if (anonCookie.trialUsed) {
      await db
        .insert(freeTrialClaims)
        .values({
          anonId: anonCookie.anonId,
          ipHash,
          deviceHash,
          userId,
          sessionId: anonCookie.sessionId ?? null,
          status: 'attached',
        })
        .onConflictDoNothing({ target: freeTrialClaims.anonId });
    }

    const response = NextResponse.json({
      ok: true,
      attached: true,
      pendingEvaluationGranted: shouldConsumeTrialAndGrantEval,
    });

    setAnonSessionCookie(response, {
      ...anonCookie,
      attachedUserId: userId,
      evaluated: true,
    });

    return response;
  } catch (error) {
    console.error('Error attaching anonymous session:', error);
    return NextResponse.json(
      { error: 'Failed to attach anonymous session' },
      { status: 500 }
    );
  }
}
