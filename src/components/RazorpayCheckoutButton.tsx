'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, CheckCircle2, Loader2, RefreshCw, Sparkles, X } from 'lucide-react';
import {
  checkoutValueInr,
  packDisplayName,
  trackBeginCheckout,
  trackPurchaseOnce,
} from '@/lib/analytics';
import { authClient } from '@/lib/auth/client';
import { useAccount } from '@/components/AccountProvider';

const PENDING_UPI_STORAGE_KEY = 'merit_pending_upi_checkout';
const PENDING_UPI_TTL_MS = 30 * 60 * 1000;
const PENDING_UPI_UPDATED_EVENT = 'merit:pending-upi-updated';

interface PendingUpiCheckout {
  orderId: string;
  packId: 'starter' | 'board-pass';
  startedAt: number;
}

function dispatchPendingUpiUpdated(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(PENDING_UPI_UPDATED_EVENT));
}

function readPendingUpiCheckout(): PendingUpiCheckout | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PENDING_UPI_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingUpiCheckout>;
    if (
      typeof parsed.orderId !== 'string' ||
      (parsed.packId !== 'starter' && parsed.packId !== 'board-pass') ||
      typeof parsed.startedAt !== 'number'
    ) {
      localStorage.removeItem(PENDING_UPI_STORAGE_KEY);
      return null;
    }
    if (Date.now() - parsed.startedAt > PENDING_UPI_TTL_MS) {
      localStorage.removeItem(PENDING_UPI_STORAGE_KEY);
      return null;
    }
    return {
      orderId: parsed.orderId,
      packId: parsed.packId,
      startedAt: parsed.startedAt,
    };
  } catch {
    return null;
  }
}

function savePendingUpiCheckout(data: PendingUpiCheckout): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PENDING_UPI_STORAGE_KEY, JSON.stringify(data));
    dispatchPendingUpiUpdated();
  } catch {}
}

function clearPendingUpiCheckout(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(PENDING_UPI_STORAGE_KEY);
    dispatchPendingUpiUpdated();
  } catch {}
}

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayFailureEvent {
  error?: {
    description?: string;
    reason?: string;
  };
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  image?: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
  };
  theme?: {
    color?: string;
  };
  modal?: {
    ondismiss?: () => void;
  };
  handler: (response: RazorpaySuccessResponse) => void | Promise<void>;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: 'payment.failed', cb: (response: RazorpayFailureEvent) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

let razorpayScriptPromise: Promise<boolean> | null = null;

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  const staleScript = document.querySelector<HTMLScriptElement>(
    'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
  );
  if (staleScript) {
    staleScript.remove();
  }

  razorpayScriptPromise = new Promise<boolean>((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) {
        resolve(true);
      } else {
        script.remove();
        razorpayScriptPromise = null;
        resolve(false);
      }
    };
    script.onerror = () => {
      script.remove();
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

interface CreateOrderResponse {
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
  pack: {
    id: 'starter' | 'board-pass';
    name: string;
    description: string;
  };
  prefill: {
    name: string;
    email: string;
  };
  error?: string;
}

export function PricingCheckoutNotice() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const checkoutPack = searchParams.get('checkout');
  const { account, hasPaidCredits, refreshAccount } = useAccount();
  const [pendingUpi, setPendingUpi] = useState<PendingUpiCheckout | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const profile = account?.profile;
  const fullMocks = profile?.fullMockCredits ?? 0;
  const drills = profile?.drillCredits ?? 0;
  const hasStackableCredits = Boolean(
    profile && (hasPaidCredits || (profile.isPaid && drills > 0) || drills > 1)
  );
  const expiryDateLabel = (() => {
    if (!hasPaidCredits || !profile?.creditsExpiresAt) return null;
    const d = new Date(profile.creditsExpiresAt);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });
  })();

  const checkPendingPayment = useCallback(
    async (target: PendingUpiCheckout, showSyncMessage: boolean) => {
      try {
        setCheckingStatus(true);
        const res = await fetch('/api/payments/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({ orderId: target.orderId }),
        });
        if (!res.ok) {
          if (showSyncMessage) {
            setStatusMessage(
              'Unable to verify payment status right now. Please open Account or try again.'
            );
          }
          return;
        }
        const data = (await res.json()) as {
          status?: 'paid' | 'authorized' | 'failed' | 'pending';
          paymentId?: string | null;
          packId?: string;
        };

        if (data.status === 'paid') {
          const paidPackId = data.packId || target.packId;
          const value = checkoutValueInr(undefined, paidPackId);
          const transactionId = data.paymentId || target.orderId;
          if (value !== null && transactionId) {
            trackPurchaseOnce({
              transactionId,
              dedupeIds: [data.paymentId || '', target.orderId, transactionId],
              value,
              itemId: paidPackId,
              itemName: packDisplayName(paidPackId),
            });
          }
          clearPendingUpiCheckout();
          setPendingUpi(null);
          void refreshAccount();
          router.push(
            `/account?payment=success&pack=${target.packId}&paymentId=${encodeURIComponent(
              data.paymentId || ''
            )}`
          );
          router.refresh();
          return;
        }

        if (data.status === 'authorized') {
          setStatusMessage(
            'Payment authorized — awaiting automatic capture from Razorpay. Tap Check Payment Status again in a few seconds.'
          );
          return;
        }

        if (data.status === 'failed') {
          clearPendingUpiCheckout();
          setPendingUpi(null);
          setStatusMessage(null);
          return;
        }

        if (showSyncMessage) {
          setStatusMessage(
            'Still syncing with Razorpay — if money was debited via UPI, credits usually arrive within 15–30 seconds. Tap Check again or open Account.'
          );
        }
      } catch {
        if (showSyncMessage) {
          setStatusMessage(
            'Still syncing with Razorpay — if money was debited via UPI, check your Account page shortly.'
          );
        }
      } finally {
        setCheckingStatus(false);
      }
    },
    [refreshAccount, router]
  );

  useEffect(() => {
    const syncPending = (autoCheck: boolean) => {
      const current = readPendingUpiCheckout();
      setPendingUpi(current);
      if (current && autoCheck) {
        void checkPendingPayment(current, false);
      }
    };

    queueMicrotask(() => {
      syncPending(true);
    });

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncPending(true);
      }
    };

    const onPendingUpdated = () => {
      syncPending(false);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener(PENDING_UPI_UPDATED_EVENT, onPendingUpdated);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener(PENDING_UPI_UPDATED_EVENT, onPendingUpdated);
    };
  }, [checkPendingPayment]);

  const handleDismissPending = () => {
    clearPendingUpiCheckout();
    setPendingUpi(null);
    setStatusMessage(null);
  };

  return (
    <div className="space-y-3">
      {pendingUpi && (
        <div className="rounded-2xl border border-[#FDE68A] bg-[#FEFCE8] px-4 py-3.5 text-xs text-[#92400E] space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="font-semibold text-[#78350F]">
                Returning from UPI payment (
                {pendingUpi.packId === 'board-pass' ? 'Complete Board Pass' : 'Starter Pack'})?
              </p>
              <p className="leading-relaxed">
                {statusMessage ||
                  'If your browser reloaded while approving UPI in GPay/PhonePe/Paytm, tap below to verify and open your credits.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDismissPending}
              aria-label="Dismiss payment status notice"
              className="min-w-8 min-h-8 flex items-center justify-center rounded-lg text-[#B45309] hover:bg-[#FEF3C7] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={checkingStatus}
              onClick={() => void checkPendingPayment(pendingUpi, true)}
              className="min-h-10 px-3.5 py-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {checkingStatus ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
              <span>{checkingStatus ? 'Checking...' : 'Check Payment Status'}</span>
            </button>
            <Link
              href="/account"
              className="min-h-10 px-3 py-2 rounded-xl bg-white hover:bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] font-semibold text-xs inline-flex items-center"
            >
              Open Account
            </Link>
          </div>
        </div>
      )}

      {(checkoutPack === 'starter' || checkoutPack === 'board-pass') && (
        <div className="rounded-2xl border border-[#C7D2FE] bg-[#EEF2FF] px-4 py-3 flex items-center gap-2.5 text-xs text-[#312E81]">
          <CheckCircle2 className="w-4 h-4 text-[#4F46E5] shrink-0" />
          <span>
            Signed in! Click{' '}
            <strong>
              Get {checkoutPack === 'board-pass' ? 'Complete Board Pass' : 'Starter Pack'}
            </strong>{' '}
            below to complete your Razorpay UPI or card checkout.
          </span>
        </div>
      )}

      {hasStackableCredits && (
        <div className="rounded-2xl border border-[#CCFBF1] bg-[#F0FDFA] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#134E4A]">
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" strokeWidth={1.75} />
            <div className="space-y-0.5">
              <p className="font-semibold text-[#115E59]">
                You currently have{' '}
                <span className="font-mono">
                  {fullMocks} Full {fullMocks === 1 ? 'Mock' : 'Mocks'}
                </span>{' '}
                and{' '}
                <span className="font-mono">
                  {drills} {drills === 1 ? 'Drill' : 'Drills'}
                </span>{' '}
                remaining
                {expiryDateLabel ? ` (valid until ${expiryDateLabel})` : ''}.
              </p>
              <p className="text-[#0F766E]">
                Any additional pack stacks onto your existing credits and extends validity by 60 days.
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 self-start sm:self-center rounded-xl bg-[#0F766E] hover:bg-[#115E59] px-3.5 py-2 text-xs font-semibold text-white transition-colors shrink-0"
          >
            <span>Go to Interview Board</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </Link>
        </div>
      )}
    </div>
  );
}

export function RazorpayCheckoutButton({
  packId,
  label,
  popular = false,
  redirectAfterAuth,
  className,
}: {
  packId: 'starter' | 'board-pass';
  label: string;
  popular?: boolean;
  redirectAfterAuth?: string;
  className?: string;
}) {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const { refreshAccount } = useAccount();
  const [status, setStatus] = useState<'idle' | 'creating' | 'verifying'>('idle');
  const [error, setError] = useState<string | null>(null);
  const authRedirectTarget = redirectAfterAuth || `/pricing?checkout=${packId}`;

  const handleCheckout = async () => {
    setError(null);

    if (!session?.user) {
      router.push(`/auth/sign-in?redirectTo=${encodeURIComponent(authRedirectTarget)}`);
      return;
    }

    setStatus('creating');
    try {
      const [scriptLoaded, orderRes] = await Promise.all([
        loadRazorpayScript(),
        fetch('/api/payments/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ packId }),
        }),
      ]);

      if (orderRes.status === 401) {
        router.push(
          `/auth/sign-in?redirectTo=${encodeURIComponent(authRedirectTarget)}`
        );
        setStatus('idle');
        return;
      }

      const orderData = (await orderRes.json().catch(() => ({}))) as CreateOrderResponse;
      if (!orderRes.ok || !orderData.orderId) {
        throw new Error(orderData.error || 'Could not start checkout. Please try again.');
      }

      if (!scriptLoaded || !window.Razorpay) {
        throw new Error(
          'Unable to load Razorpay Checkout. Check your connection or disable script blockers and retry.'
        );
      }

      const checkoutValue = checkoutValueInr(orderData.amount, packId);
      if (checkoutValue !== null) {
        trackBeginCheckout({
          packId,
          itemName: orderData.pack?.name || packDisplayName(packId),
          value: checkoutValue,
          currency: orderData.currency || 'INR',
        });
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'Merit',
        description: orderData.pack.description,
        image: `${window.location.origin}/icons/icon-192.png`,
        order_id: orderData.orderId,
        prefill: {
          name: orderData.prefill.name || undefined,
          email: orderData.prefill.email || undefined,
        },
        theme: { color: '#4F46E5' },
        modal: {
          ondismiss: () => {
            clearPendingUpiCheckout();
            setStatus('idle');
          },
        },
        handler: async (response) => {
          setStatus('verifying');
          setError(null);
          try {
            const verifyRes = await fetch('/api/payments/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                order_id: orderData.orderId,
                ...response,
              }),
            });
            const verifyData = (await verifyRes.json().catch(() => ({}))) as {
              success?: boolean;
              pending?: boolean;
              message?: string;
              error?: string;
            };
            if (verifyRes.status === 202 || verifyData.pending) {
              savePendingUpiCheckout({
                orderId: orderData.orderId,
                packId,
                startedAt: Date.now(),
              });
              setError(
                verifyData.message ||
                  `Payment ${response.razorpay_payment_id} is authorized and awaiting capture. Credits will unlock automatically once captured.`
              );
              setStatus('idle');
              return;
            }
            if (!verifyRes.ok || !verifyData.success) {
              throw new Error(
                verifyData.error ||
                  `Verification is still syncing for Payment ID ${response.razorpay_payment_id}. Check your Account page shortly or contact support.`
              );
            }

            clearPendingUpiCheckout();
            void refreshAccount();
            const purchaseValue = checkoutValueInr(orderData.amount, packId);
            const paymentId = response.razorpay_payment_id;
            if (purchaseValue !== null && (paymentId || orderData.orderId)) {
              trackPurchaseOnce({
                transactionId: paymentId || orderData.orderId,
                dedupeIds: [paymentId, orderData.orderId],
                value: purchaseValue,
                itemId: packId,
                itemName: orderData.pack?.name || packDisplayName(packId),
              });
            }
            router.push(
              `/account?payment=success&pack=${packId}&paymentId=${encodeURIComponent(
                response.razorpay_payment_id
              )}`
            );
            router.refresh();
          } catch (verifyErr) {
            setError(
              verifyErr instanceof Error
                ? verifyErr.message
                : `Payment ${response.razorpay_payment_id} received, but instant verification failed. Credits will sync automatically via webhook.`
            );
            setStatus('idle');
          }
        },
      });

      rzp.on('payment.failed', (failure) => {
        setError(
          failure?.error?.description ||
            'Payment failed or was declined. No amount was credited; please try again.'
        );
        setStatus('idle');
      });

      savePendingUpiCheckout({
        orderId: orderData.orderId,
        packId,
        startedAt: Date.now(),
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start checkout.');
      setStatus('idle');
    }
  };

  const busy = status !== 'idle';
  const buttonText =
    status === 'creating'
      ? 'Opening Razorpay...'
      : status === 'verifying'
        ? 'Confirming credits...'
        : label;

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleCheckout}
        disabled={busy}
        className={
          className ||
          `w-full min-h-11 py-3 sm:py-2.5 px-4 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 ${
            popular
              ? 'bg-[#18181B] hover:bg-[#27272A] text-white shadow-[0_2px_0_#000] active:translate-y-0.5'
              : 'bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B]'
          }`
        }
      >
        {busy ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>{buttonText}</span>
          </>
        ) : (
          <>
            <span>{buttonText}</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </>
        )}
      </button>
      {error && (
        <p className="text-[11px] text-rose-600 text-center leading-snug" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
