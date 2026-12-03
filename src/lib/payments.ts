import { neon } from '@neondatabase/serverless';
import { and, eq, isNull } from 'drizzle-orm';
import { candidateProfiles, getDb, paymentOrders } from '@/db';
import { getPaidPack, type PaidPackId } from '@/lib/razorpay';

export interface FulfillPaidOrderParams {
  orderId: string;
  paymentId: string;
  source: 'verify' | 'webhook' | 'poll';
  expectedUserId?: string;
  expectedAmountPaise?: number;
  expectedCurrency?: string;
}

export type FulfillPaidOrderResult =
  | {
      ok: true;
      alreadyCredited: boolean;
      orderId: string;
      paymentId: string;
      packId: PaidPackId;
      credits: {
        drillCredits: number;
        fullMockCredits: number;
        creditsExpiresAt: string | null;
      };
    }
  | {
      ok: false;
      reason:
        | 'ORDER_NOT_FOUND'
        | 'FORBIDDEN'
        | 'CURRENCY_MISMATCH'
        | 'AMOUNT_MISMATCH'
        | 'INVALID_PACK';
    };

/**
 * Atomically claims an uncredited payment_orders row and increments candidate_profiles
 * credits in a single Postgres CTE statement so duplicate verify/webhook calls never double-credit.
 */
export async function fulfillPaidOrder(
  params: FulfillPaidOrderParams
): Promise<FulfillPaidOrderResult> {
  const db = getDb();

  const [order] = await db
    .select()
    .from(paymentOrders)
    .where(eq(paymentOrders.razorpayOrderId, params.orderId))
    .limit(1);

  if (!order) {
    return { ok: false, reason: 'ORDER_NOT_FOUND' };
  }

  if (params.expectedUserId && order.userId !== params.expectedUserId) {
    return { ok: false, reason: 'FORBIDDEN' };
  }

  if (
    params.expectedCurrency &&
    params.expectedCurrency.toUpperCase() !== order.currency.toUpperCase()
  ) {
    return { ok: false, reason: 'CURRENCY_MISMATCH' };
  }

  if (
    typeof params.expectedAmountPaise === 'number' &&
    params.expectedAmountPaise !== order.amountPaise
  ) {
    return { ok: false, reason: 'AMOUNT_MISMATCH' };
  }

  const pack = getPaidPack(order.packId);
  if (!pack) {
    return { ok: false, reason: 'INVALID_PACK' };
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is not configured.');
  }

  const sqlClient = neon(databaseUrl);
  const rows = (await sqlClient`
    WITH claimed AS (
      UPDATE payment_orders
      SET
        status = 'paid',
        razorpay_payment_id = COALESCE(razorpay_payment_id, ${params.paymentId}),
        source = COALESCE(source, ${params.source}),
        credited_at = NOW(),
        updated_at = NOW()
      WHERE razorpay_order_id = ${params.orderId}
        AND pack_id = ${pack.id}
        AND credited_at IS NULL
      RETURNING user_id, pack_id, razorpay_order_id, razorpay_payment_id
    ),
    upserted_profile AS (
      INSERT INTO candidate_profiles (
        user_id,
        is_paid,
        drill_credits,
        full_mock_credits,
        credits_expires_at,
        created_at,
        updated_at
      )
      SELECT
        c.user_id,
        true,
        1 + ${pack.drillCredits},
        ${pack.fullMockCredits},
        NOW() + (${pack.validityDays} * INTERVAL '1 day'),
        NOW(),
        NOW()
      FROM claimed c
      ON CONFLICT (user_id) DO UPDATE SET
        is_paid = true,
        drill_credits = candidate_profiles.drill_credits + ${pack.drillCredits},
        full_mock_credits = candidate_profiles.full_mock_credits + ${pack.fullMockCredits},
        credits_expires_at = GREATEST(
          COALESCE(candidate_profiles.credits_expires_at, NOW()),
          NOW() + (${pack.validityDays} * INTERVAL '1 day')
        ),
        updated_at = NOW()
      RETURNING user_id, drill_credits, full_mock_credits, credits_expires_at
    )
    SELECT
      c.razorpay_order_id AS "orderId",
      c.razorpay_payment_id AS "paymentId",
      c.pack_id AS "packId",
      p.drill_credits AS "drillCredits",
      p.full_mock_credits AS "fullMockCredits",
      p.credits_expires_at AS "creditsExpiresAt"
    FROM claimed c
    JOIN upserted_profile p ON p.user_id = c.user_id
  `) as Array<{
    orderId: string;
    paymentId: string;
    packId: string;
    drillCredits: number;
    fullMockCredits: number;
    creditsExpiresAt: string | Date | null;
  }>;

  if (rows.length > 0) {
    const fulfilled = rows[0];
    return {
      ok: true,
      alreadyCredited: false,
      orderId: fulfilled.orderId,
      paymentId: fulfilled.paymentId,
      packId: pack.id,
      credits: {
        drillCredits: Number(fulfilled.drillCredits),
        fullMockCredits: Number(fulfilled.fullMockCredits),
        creditsExpiresAt: fulfilled.creditsExpiresAt
          ? new Date(fulfilled.creditsExpiresAt).toISOString()
          : null,
      },
    };
  }

  // Already credited concurrently or earlier; return current profile credits idempotently.
  const [profile] = await db
    .select({
      drillCredits: candidateProfiles.drillCredits,
      fullMockCredits: candidateProfiles.fullMockCredits,
      creditsExpiresAt: candidateProfiles.creditsExpiresAt,
    })
    .from(candidateProfiles)
    .where(eq(candidateProfiles.userId, order.userId))
    .limit(1);

  return {
    ok: true,
    alreadyCredited: true,
    orderId: order.razorpayOrderId,
    paymentId: order.razorpayPaymentId || params.paymentId,
    packId: pack.id,
    credits: {
      drillCredits: profile?.drillCredits ?? 0,
      fullMockCredits: profile?.fullMockCredits ?? 0,
      creditsExpiresAt: profile?.creditsExpiresAt
        ? profile.creditsExpiresAt.toISOString()
        : null,
    },
  };
}

/**
 * Marks a pending unpaid order as failed without overwriting already-paid orders.
 */
export async function markOrderFailedIfUnpaid(orderId: string): Promise<void> {
  const db = getDb();
  await db
    .update(paymentOrders)
    .set({
      status: 'failed',
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(paymentOrders.razorpayOrderId, orderId),
        eq(paymentOrders.status, 'created'),
        isNull(paymentOrders.creditedAt)
      )
    );
}
