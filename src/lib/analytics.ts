import { PRICING_PACKS } from '@/lib/site-config';

const GA_ID_PATTERN = /^G-[A-Za-z0-9]+$/;
const ADS_ID_PATTERN = /^AW-\d+$/;

const AUTH_INTENT_KEY = 'merit_auth_intent';
const AUTH_INTENT_MAX_AGE_MS = 15 * 60 * 1000;
const NEW_ACCOUNT_WINDOW_MS = 10 * 60 * 1000;
const PURCHASE_STORAGE_KEY = 'merit_tracked_purchases';
const FREE_DRILL_PENDING_KEY = 'merit_free_drill_pending';

const purchaseIds = new Set<string>();

export function readGaMeasurementId(): string | null {
  const value = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim();
  return value && GA_ID_PATTERN.test(value) ? value : null;
}

export function readGoogleAdsId(): string | null {
  const value = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID?.trim();
  return value && ADS_ID_PATTERN.test(value) ? value : null;
}

export function analyticsEnabled(): boolean {
  return Boolean(readGaMeasurementId() || readGoogleAdsId());
}

type EventParams = Record<string, unknown>;

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export function trackEvent(name: string, params?: EventParams): void {
  if (typeof window === 'undefined') return;
  if (!analyticsEnabled() && typeof window.gtag !== 'function') return;
  const payload = params ?? {};
  const send = () => {
    if (typeof window.gtag !== 'function') return false;
    window.gtag('event', name, payload);
    return true;
  };
  if (send()) return;
  const started = Date.now();
  const timer = window.setInterval(() => {
    if (send() || Date.now() - started > 8000) {
      window.clearInterval(timer);
    }
  }, 250);
}

function readTimestamp(value: unknown): number | null {
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isNaN(time) ? null : time;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const time = new Date(value).getTime();
    return Number.isNaN(time) ? null : time;
  }
  return null;
}

export function markGoogleSignInAttempt(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(AUTH_INTENT_KEY, String(Date.now()));
  } catch {
    // Tracking is best-effort when storage is blocked.
  }
}

export function consumeGoogleSignInEvent(user: { id?: string; createdAt?: unknown }): void {
  if (typeof window === 'undefined' || !user.id) return;
  let started = Number.NaN;
  try {
    const raw = sessionStorage.getItem(AUTH_INTENT_KEY);
    if (!raw) return;
    started = Number(raw);
    sessionStorage.removeItem(AUTH_INTENT_KEY);
  } catch {
    return;
  }
  if (!Number.isFinite(started) || Date.now() - started > AUTH_INTENT_MAX_AGE_MS) return;
  const createdAt = readTimestamp(user.createdAt);
  const isNew =
    createdAt !== null && Math.abs(Date.now() - createdAt) < NEW_ACCOUNT_WINDOW_MS;
  trackEvent(isNew ? 'sign_up' : 'login', { method: 'Google' });
}

export function trackDrillStart(drillSeat: number = 1, isFreeTrial = true): void {
  if (typeof window === 'undefined') return;
  try {
    if (sessionStorage.getItem(FREE_DRILL_PENDING_KEY)) return;
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(FREE_DRILL_PENDING_KEY, id);
  } catch {
    return;
  }
  trackEvent('drill_start', {
    drill_seat: drillSeat,
    free_trial: isFreeTrial,
  });
}

export function clearDrillTracking(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(FREE_DRILL_PENDING_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export function trackDrillComplete(
  drillSeat: number | null | undefined,
  isFreeTrial = true
): void {
  if (typeof window === 'undefined' || !drillSeat) return;
  let id: string | null = null;
  try {
    id = sessionStorage.getItem(FREE_DRILL_PENDING_KEY);
    if (!id) return;
    const doneKey = `merit_free_drill_done_${id}`;
    if (sessionStorage.getItem(doneKey)) {
      sessionStorage.removeItem(FREE_DRILL_PENDING_KEY);
      return;
    }
    sessionStorage.setItem(doneKey, '1');
    sessionStorage.removeItem(FREE_DRILL_PENDING_KEY);
  } catch {
    return;
  }
  trackEvent('drill_complete', {
    drill_seat: drillSeat,
    free_trial: isFreeTrial,
  });
}

export const trackFreeDrillStart = trackDrillStart;
export const clearFreeDrillTracking = clearDrillTracking;
export const trackFreeDrillComplete = trackDrillComplete;

export function checkoutValueInr(amountPaise: number | undefined, packId: string): number | null {
  if (typeof amountPaise === 'number' && Number.isFinite(amountPaise) && amountPaise > 0) {
    return Math.round(amountPaise) / 100;
  }
  const pack = PRICING_PACKS.find((item) => item.id === packId);
  return pack && pack.priceInr > 0 ? pack.priceInr : null;
}

export function packDisplayName(packId: string): string {
  return PRICING_PACKS.find((item) => item.id === packId)?.name ?? packId;
}

function readTrackedPurchases(): Set<string> {
  const seen = new Set(purchaseIds);
  if (typeof window === 'undefined') return seen;
  try {
    const raw = sessionStorage.getItem(PURCHASE_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (Array.isArray(parsed)) {
      for (const id of parsed) {
        if (typeof id === 'string' && id) seen.add(id);
      }
    }
  } catch {
    // Fall back to the in-memory set.
  }
  return seen;
}

function writeTrackedPurchases(seen: Set<string>): void {
  for (const id of seen) purchaseIds.add(id);
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(PURCHASE_STORAGE_KEY, JSON.stringify([...seen].slice(-40)));
  } catch {
    // The in-memory set still prevents a second fire in this page load.
  }
}

export function trackPurchaseOnce(input: {
  transactionId: string;
  dedupeIds: string[];
  value: number;
  itemId: string;
  itemName: string;
}): void {
  const ids = input.dedupeIds.filter((id) => typeof id === 'string' && id.length > 0);
  if (!input.transactionId || ids.length === 0 || !Number.isFinite(input.value)) return;
  const seen = readTrackedPurchases();
  if (ids.some((id) => seen.has(id))) return;
  for (const id of ids) seen.add(id);
  writeTrackedPurchases(seen);
  trackEvent('purchase', {
    transaction_id: input.transactionId,
    value: input.value,
    currency: 'INR',
    items: [
      {
        item_id: input.itemId,
        item_name: input.itemName,
        price: input.value,
        quantity: 1,
      },
    ],
  });
}

export function trackBeginCheckout(input: {
  packId: string;
  itemName: string;
  value: number;
  currency?: string;
}): void {
  if (!Number.isFinite(input.value)) return;
  trackEvent('begin_checkout', {
    currency: input.currency || 'INR',
    value: input.value,
    items: [
      {
        item_id: input.packId,
        item_name: input.itemName,
        price: input.value,
        quantity: 1,
      },
    ],
  });
}
