import crypto from 'node:crypto';

export type PaidPackId = 'starter' | 'board-pass';

export interface PaidPackConfig {
  id: PaidPackId;
  name: string;
  description: string;
  amountPaise: number;
  amountInr: number;
  fullMockCredits: number;
  drillCredits: number;
  validityDays: number;
}

export const PAID_PACK_CATALOG: Record<PaidPackId, PaidPackConfig> = {
  starter: {
    id: 'starter',
    name: 'Starter Pack',
    description: '3 Full 4-Member Board Interviews · 60-day validity',
    amountPaise: 19900,
    amountInr: 199,
    fullMockCredits: 3,
    drillCredits: 0,
    validityDays: 60,
  },
  'board-pass': {
    id: 'board-pass',
    name: 'Complete Board Pass',
    description: '5 Full Mocks + 5 Single-Seat Drills · 60-day validity',
    amountPaise: 49900,
    amountInr: 499,
    fullMockCredits: 5,
    drillCredits: 5,
    validityDays: 60,
  },
};

export function getPaidPack(packId: unknown): PaidPackConfig | null {
  if (typeof packId !== 'string') return null;
  if (packId === 'starter' || packId === 'board-pass') {
    return PAID_PACK_CATALOG[packId];
  }
  return null;
}

export interface RazorpayCredentials {
  keyId: string;
  keySecret: string;
}

export function getRazorpayCredentials(): RazorpayCredentials | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    return null;
  }
  return { keyId, keySecret };
}

export interface CreateRazorpayOrderParams {
  amountPaise: number;
  currency: 'INR';
  receipt: string;
  notes: Record<string, string>;
}

export interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

export interface RazorpayPaymentEntity {
  id: string;
  order_id: string | null;
  amount: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed' | string;
  captured?: boolean;
  method?: string;
}

function getRazorpayAuthHeader(creds: RazorpayCredentials): string {
  return `Basic ${Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64')}`;
}

/**
 * Creates an order in Razorpay via REST API using server-side credentials.
 */
export async function createRazorpayOrder(
  params: CreateRazorpayOrderParams,
  credentials?: RazorpayCredentials
): Promise<RazorpayOrderResponse> {
  const creds = credentials ?? getRazorpayCredentials();
  if (!creds) {
    throw new Error('Razorpay API credentials are not configured.');
  }

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: getRazorpayAuthHeader(creds),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: params.currency,
      receipt: params.receipt,
      notes: params.notes,
    }),
  });

  const payload = (await response.json().catch(() => null)) as
    | (RazorpayOrderResponse & { error?: { description?: string; code?: string } })
    | null;

  if (!response.ok || !payload?.id) {
    const detail =
      payload?.error?.description ||
      payload?.error?.code ||
      `Razorpay Orders API returned HTTP ${response.status}`;
    throw new Error(detail);
  }

  return payload;
}

/**
 * Fetches a single payment from Razorpay REST API using server-side credentials.
 */
export async function fetchRazorpayPayment(
  paymentId: string,
  credentials?: RazorpayCredentials
): Promise<RazorpayPaymentEntity> {
  const creds = credentials ?? getRazorpayCredentials();
  if (!creds) {
    throw new Error('Razorpay API credentials are not configured.');
  }

  const response = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      method: 'GET',
      headers: {
        Authorization: getRazorpayAuthHeader(creds),
      },
      cache: 'no-store',
    }
  );

  const payload = (await response.json().catch(() => null)) as
    | (RazorpayPaymentEntity & { error?: { description?: string; code?: string } })
    | null;

  if (!response.ok || !payload?.id) {
    const detail =
      payload?.error?.description ||
      payload?.error?.code ||
      `Razorpay Payments API returned HTTP ${response.status}`;
    throw new Error(detail);
  }

  return payload;
}

/**
 * Fetches all payments associated with a Razorpay order via REST API.
 */
export async function fetchRazorpayOrderPayments(
  orderId: string,
  credentials?: RazorpayCredentials
): Promise<RazorpayPaymentEntity[]> {
  const creds = credentials ?? getRazorpayCredentials();
  if (!creds) {
    throw new Error('Razorpay API credentials are not configured.');
  }

  const response = await fetch(
    `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}/payments`,
    {
      method: 'GET',
      headers: {
        Authorization: getRazorpayAuthHeader(creds),
      },
      cache: 'no-store',
    }
  );

  const payload = (await response.json().catch(() => null)) as
    | {
        items?: RazorpayPaymentEntity[];
        error?: { description?: string; code?: string };
      }
    | null;

  if (!response.ok || !Array.isArray(payload?.items)) {
    const detail =
      payload?.error?.description ||
      payload?.error?.code ||
      `Razorpay Order Payments API returned HTTP ${response.status}`;
    throw new Error(detail);
  }

  return payload.items;
}

/**
 * Constant-time comparison of two hex-encoded digests.
 */
export function timingSafeHexEqual(expectedHex: string, actualHex: string): boolean {
  const normalizedExpected = expectedHex.trim().toLowerCase();
  const normalizedActual = actualHex.trim().toLowerCase();

  if (
    !normalizedExpected ||
    !normalizedActual ||
    normalizedExpected.length % 2 !== 0 ||
    normalizedActual.length % 2 !== 0 ||
    !/^[0-9a-f]+$/.test(normalizedExpected) ||
    !/^[0-9a-f]+$/.test(normalizedActual)
  ) {
    return false;
  }

  const expectedBuf = Buffer.from(normalizedExpected, 'hex');
  const actualBuf = Buffer.from(normalizedActual, 'hex');

  if (expectedBuf.length === 0 || expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Verifies the HMAC-SHA256 signature returned by Razorpay Standard Checkout.
 */
export function verifyCheckoutSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret: string;
}): boolean {
  const digest = crypto
    .createHmac('sha256', params.keySecret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest('hex');

  return timingSafeHexEqual(digest, params.signature);
}

/**
 * Verifies the HMAC-SHA256 x-razorpay-signature header on webhook payloads.
 */
export function verifyWebhookSignature(params: {
  rawBody: string;
  signature: string;
  webhookSecret: string;
}): boolean {
  const digest = crypto
    .createHmac('sha256', params.webhookSecret)
    .update(params.rawBody)
    .digest('hex');

  return timingSafeHexEqual(digest, params.signature);
}
