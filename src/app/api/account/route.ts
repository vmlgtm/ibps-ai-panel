import { NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { auth } from '@/lib/auth/server';
import { candidateProfiles, getDb, interviewAttempts, paymentOrders } from '@/db';

const ALLOWED_EXAMS = new Set(['IBPS PO', 'SBI PO']);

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
