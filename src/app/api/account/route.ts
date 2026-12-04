import { NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { auth } from '@/lib/auth/server';
import { candidateProfiles, getDb, interviewAttempts, paymentOrders } from '@/db';

const ALLOWED_EXAMS = new Set(['IBPS PO', 'SBI PO']);
const ALLOWED_CAREER_STATUSES = new Set(['fresher', 'gap', 'working']);
const ALLOWED_LANGUAGES = new Set(['english', 'hinglish', 'hindi']);
const ALLOWED_SESSION_MODES = new Set(['quick', 'full']);
const ALLOWED_TEMPERAMENTS = new Set(['standard', 'stress']);

function sanitizeOptionalString(value: unknown, maxLen = 120): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

export async function GET() {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = getDb();
    const userId = session.user.id;

    await db
      .insert(candidateProfiles)
      .values({
        userId,
        fullName: session.user.name || null,
        drillCredits: 1,
        fullMockCredits: 0,
      })
      .onConflictDoNothing({ target: candidateProfiles.userId });

    const [profile] = await db
      .select()
      .from(candidateProfiles)
      .where(eq(candidateProfiles.userId, userId))
      .limit(1);

    const attempts = await db
      .select({
        id: interviewAttempts.id,
        targetExam: interviewAttempts.targetExam,
        sessionMode: interviewAttempts.sessionMode,
        drillSeat: interviewAttempts.drillSeat,
        overallScore: interviewAttempts.overallScore,
        verdict: interviewAttempts.verdict,
        reportJson: interviewAttempts.reportJson,
        createdAt: interviewAttempts.createdAt,
      })
      .from(interviewAttempts)
      .where(eq(interviewAttempts.userId, userId))
      .orderBy(desc(interviewAttempts.createdAt))
      .limit(10);

    const orders = await db
      .select({
        id: paymentOrders.id,
        packId: paymentOrders.packId,
        amountPaise: paymentOrders.amountPaise,
        currency: paymentOrders.currency,
        razorpayOrderId: paymentOrders.razorpayOrderId,
        razorpayPaymentId: paymentOrders.razorpayPaymentId,
        creditedAt: paymentOrders.creditedAt,
        createdAt: paymentOrders.createdAt,
      })
      .from(paymentOrders)
      .where(and(eq(paymentOrders.userId, userId), eq(paymentOrders.status, 'paid')))
      .orderBy(desc(paymentOrders.createdAt))
      .limit(10);

    return NextResponse.json({
      user: {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
        image: session.user.image ?? null,
      },
      profile: profile ?? null,
      attempts,
      orders,
    });
  } catch (error) {
    console.error('Error loading account:', error);
    return NextResponse.json(
      { error: 'Failed to load account profile' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const userId = session.user.id;
    const db = getDb();

    await db
      .insert(candidateProfiles)
      .values({
        userId,
        fullName: session.user.name || null,
        drillCredits: 1,
        fullMockCredits: 0,
      })
      .onConflictDoNothing({ target: candidateProfiles.userId });

    const fullName = sanitizeOptionalString(body.fullName, 120);
    const degree = sanitizeOptionalString(body.degree, 80);
    const stream = sanitizeOptionalString(body.stream, 120);
    const graduationYear = sanitizeOptionalString(body.graduationYear, 16);
    const hometown = sanitizeOptionalString(body.hometown, 120);
    const state = sanitizeOptionalString(body.state, 80);
    const preferredBank = sanitizeOptionalString(body.preferredBank, 120);
    const targetExamRaw =
      typeof body.targetExam === 'string' && ALLOWED_EXAMS.has(body.targetExam)
        ? body.targetExam
        : undefined;
    const careerStatusRaw =
      typeof body.careerStatus === 'string' && ALLOWED_CAREER_STATUSES.has(body.careerStatus)
        ? body.careerStatus
        : undefined;
    const gapOrWorkDetails = sanitizeOptionalString(body.gapOrWorkDetails, 300);
    const hobbies = sanitizeOptionalString(body.hobbies, 300);
    const resumeHighlights = sanitizeOptionalString(body.resumeHighlights, 1200);
    const languagePrefRaw =
      typeof body.languagePref === 'string' && ALLOWED_LANGUAGES.has(body.languagePref)
        ? body.languagePref
        : undefined;
    const sessionModeRaw =
      typeof body.sessionMode === 'string' && ALLOWED_SESSION_MODES.has(body.sessionMode)
        ? body.sessionMode
        : undefined;
    const boardTemperamentRaw =
      typeof body.boardTemperament === 'string' && ALLOWED_TEMPERAMENTS.has(body.boardTemperament)
        ? body.boardTemperament
        : undefined;

    const updateSet: Partial<typeof candidateProfiles.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (fullName !== undefined) updateSet.fullName = fullName;
    if (degree !== undefined) updateSet.degree = degree;
    if (stream !== undefined) updateSet.stream = stream;
    if (graduationYear !== undefined) updateSet.graduationYear = graduationYear;
    if (hometown !== undefined) updateSet.hometown = hometown;
    if (state !== undefined) updateSet.state = state;
    if (preferredBank !== undefined) updateSet.preferredBank = preferredBank;
    if (targetExamRaw !== undefined) updateSet.targetExam = targetExamRaw;
    if (careerStatusRaw !== undefined) updateSet.careerStatus = careerStatusRaw;
    if (gapOrWorkDetails !== undefined) updateSet.gapOrWorkDetails = gapOrWorkDetails;
    if (hobbies !== undefined) updateSet.hobbies = hobbies;
    if (resumeHighlights !== undefined) updateSet.resumeHighlights = resumeHighlights;
    if (languagePrefRaw !== undefined) updateSet.languagePref = languagePrefRaw;
    if (sessionModeRaw !== undefined) updateSet.sessionMode = sessionModeRaw;
    if (boardTemperamentRaw !== undefined) updateSet.boardTemperament = boardTemperamentRaw;

    const [updated] = await db
      .update(candidateProfiles)
      .set(updateSet)
      .where(eq(candidateProfiles.userId, userId))
      .returning();

    return NextResponse.json({
      success: true,
      profile: updated,
    });
  } catch (error) {
    console.error('Error updating account profile:', error);
    return NextResponse.json(
      { error: 'Failed to update account profile' },
      { status: 500 }
    );
  }
}
