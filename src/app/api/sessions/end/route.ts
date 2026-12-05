import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { auth } from '@/lib/auth/server';
import { getDb, interviewSessions } from '@/db';
import { readAnonSessionFromRequest } from '@/lib/anon-session';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface EndSessionBody {
  sessionId?: string;
  status?: 'abandoned' | 'errored';
  endReason?: string;
  errorMessage?: string;
  durationSec?: number;
  turnCount?: number;
}

export async function POST(request: Request) {
  try {
    const { data: session } = await auth.getSession();
    const anonCookie = !session?.user ? readAnonSessionFromRequest(request) : null;
    const ownerUserId = session?.user?.id || (anonCookie ? `anon:${anonCookie.anonId}` : null);
    if (!ownerUserId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as EndSessionBody;
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
    if (!UUID_REGEX.test(sessionId)) {
      return NextResponse.json({ error: 'Invalid sessionId' }, { status: 400 });
    }

    const nextStatus = body.status === 'errored' ? 'errored' : 'abandoned';
    const endReason =
      typeof body.endReason === 'string' && body.endReason.trim().length > 0
        ? body.endReason.trim().slice(0, 120)
        : nextStatus;
    const errorMessage =
      typeof body.errorMessage === 'string' && body.errorMessage.trim().length > 0
        ? body.errorMessage.trim().slice(0, 500)
        : null;
    const durationSec =
      typeof body.durationSec === 'number' && Number.isFinite(body.durationSec) && body.durationSec >= 0
        ? Math.round(body.durationSec)
        : null;
    const turnCount =
      typeof body.turnCount === 'number' && Number.isFinite(body.turnCount) && body.turnCount >= 0
        ? Math.round(body.turnCount)
        : null;

    const db = getDb();
    await db
      .update(interviewSessions)
      .set({
        status: nextStatus,
        endReason,
        errorMessage,
        durationSec,
        turnCount,
        endedAt: new Date(),
      })
      .where(
        and(
          eq(interviewSessions.id, sessionId),
          eq(interviewSessions.userId, ownerUserId),
          eq(interviewSessions.status, 'started')
        )
      );

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.warn('Best-effort session end update failed:', error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
