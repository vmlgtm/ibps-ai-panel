import crypto from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import { eq, or } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { freeTrialClaims, getDb } from '@/db';

export const ANON_SESSION_COOKIE_NAME = 'merit_anon_session';
export const DEVICE_ID_COOKIE_NAME = 'merit_device_id';
const ANON_COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

export interface AnonSessionCookiePayload {
  anonId: string;
  trialUsed: boolean;
  sessionId?: string | null;
  evaluated?: boolean;
  attachedUserId?: string | null;
  issuedAt: number;
}

let tableInitPromise: Promise<void> | null = null;

function getSigningSecret(): string {
  const secret =
    process.env.NEON_AUTH_COOKIE_SECRET?.trim() ||
    process.env.ANON_SESSION_SECRET?.trim() ||
    process.env.DATABASE_URL?.trim();
  if (secret) return secret;
  return 'merit-dev-anon-fallback-secret';
}

function signPayload(encodedJson: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedJson)
    .digest('base64url');
}

function timingSafeStrEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function serializeAnonSessionCookie(payload: AnonSessionCookiePayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

export function parseAnonSessionCookieValue(raw: string | undefined | null): AnonSessionCookiePayload | null {
  if (!raw || typeof raw !== 'string') return null;
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = signPayload(encoded);
  if (!timingSafeStrEqual(expectedSig, sig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as Partial<AnonSessionCookiePayload>;
    if (!parsed || typeof parsed.anonId !== 'string' || !parsed.anonId.trim()) {
      return null;
    }
    return {
      anonId: parsed.anonId.trim(),
      trialUsed: Boolean(parsed.trialUsed),
      sessionId: typeof parsed.sessionId === 'string' ? parsed.sessionId : null,
      evaluated: Boolean(parsed.evaluated),
      attachedUserId: typeof parsed.attachedUserId === 'string' ? parsed.attachedUserId : null,
      issuedAt: typeof parsed.issuedAt === 'number' ? parsed.issuedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function readCookieFromRequest(request: Request, cookieName: string): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  const pairs = header.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === cookieName) {
      const val = pair.slice(idx + 1).trim();
      try {
        return decodeURIComponent(val);
      } catch {
        return val;
      }
    }
  }
  return null;
}

export function readAnonSessionFromRequest(request: Request): AnonSessionCookiePayload | null {
  const raw = readCookieFromRequest(request, ANON_SESSION_COOKIE_NAME);
  return parseAnonSessionCookieValue(raw);
}

export function setAnonSessionCookie(
  response: NextResponse,
  payload: AnonSessionCookiePayload
): void {
  const value = serializeAnonSessionCookie(payload);
  response.cookies.set(ANON_SESSION_COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ANON_COOKIE_MAX_AGE_SEC,
  });
}

export function hashTrialIdentifier(raw: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(raw.trim().toLowerCase())
    .digest('hex');
}

export function extractClientIp(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  return null;
}

export function extractDeviceId(request: Request): string | null {
  const fromHeader = request.headers.get('x-device-id')?.trim();
  if (fromHeader && fromHeader.length >= 8 && fromHeader.length <= 128) {
    return fromHeader;
  }
  const fromCookie = readCookieFromRequest(request, DEVICE_ID_COOKIE_NAME)?.trim();
  if (fromCookie && fromCookie.length >= 8 && fromCookie.length <= 128) {
    return fromCookie;
  }
  return null;
}

export function extractTrialHashes(request: Request): {
  ipHash: string | null;
  deviceHash: string | null;
} {
  const ip = extractClientIp(request);
  const deviceId = extractDeviceId(request);
  return {
    ipHash: ip ? hashTrialIdentifier(`ip:${ip}`) : null,
    deviceHash: deviceId ? hashTrialIdentifier(`dev:${deviceId}`) : null,
  };
}

/**
 * Ensures free_trial_claims exists even on fresh preview branches where
 * drizzle-kit push hasn't been executed manually.
 */
export async function ensureFreeTrialClaimsTable(): Promise<void> {
  if (tableInitPromise) return tableInitPromise;

  tableInitPromise = (async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) return;
    const sqlClient = neon(databaseUrl);
    await sqlClient`
      CREATE TABLE IF NOT EXISTS free_trial_claims (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        anon_id text NOT NULL UNIQUE,
        ip_hash text,
        device_hash text,
        user_id text,
        session_id uuid,
        status text NOT NULL DEFAULT 'started',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `;
    await sqlClient`CREATE INDEX IF NOT EXISTS free_trial_claims_ip_hash_idx ON free_trial_claims (ip_hash)`;
    await sqlClient`CREATE INDEX IF NOT EXISTS free_trial_claims_device_hash_idx ON free_trial_claims (device_hash)`;
    await sqlClient`CREATE INDEX IF NOT EXISTS free_trial_claims_user_id_idx ON free_trial_claims (user_id)`;
  })().catch((err) => {
    tableInitPromise = null;
    console.warn('Could not ensure free_trial_claims table:', err);
  });

  return tableInitPromise;
}

export async function findExistingFreeTrialClaim(params: {
  anonId?: string | null;
  ipHash?: string | null;
  deviceHash?: string | null;
  userId?: string | null;
}) {
  await ensureFreeTrialClaimsTable();
  const db = getDb();

  const conditions = [];
  if (params.anonId) {
    conditions.push(eq(freeTrialClaims.anonId, params.anonId));
  }
  if (params.ipHash) {
    conditions.push(eq(freeTrialClaims.ipHash, params.ipHash));
  }
  if (params.deviceHash) {
    conditions.push(eq(freeTrialClaims.deviceHash, params.deviceHash));
  }
  if (params.userId) {
    conditions.push(eq(freeTrialClaims.userId, params.userId));
  }

  if (conditions.length === 0) return null;

  const [existing] = await db
    .select()
    .from(freeTrialClaims)
    .where(conditions.length === 1 ? conditions[0] : or(...conditions))
    .limit(1);

  return existing ?? null;
}

export async function recordFreeTrialClaim(params: {
  anonId: string;
  ipHash: string | null;
  deviceHash: string | null;
  userId?: string | null;
  sessionId?: string | null;
  status?: 'started' | 'attached' | 'evaluated';
}): Promise<void> {
  await ensureFreeTrialClaimsTable();
  const db = getDb();
  await db
    .insert(freeTrialClaims)
    .values({
      anonId: params.anonId,
      ipHash: params.ipHash,
      deviceHash: params.deviceHash,
      userId: params.userId ?? null,
      sessionId: params.sessionId ?? null,
      status: params.status ?? 'started',
    })
    .onConflictDoNothing({ target: freeTrialClaims.anonId });
}

export async function deleteFreeTrialClaim(anonId: string): Promise<void> {
  try {
    await ensureFreeTrialClaimsTable();
    const db = getDb();
    await db.delete(freeTrialClaims).where(eq(freeTrialClaims.anonId, anonId));
  } catch (err) {
    console.warn('Failed to roll back free trial claim:', err);
  }
}
