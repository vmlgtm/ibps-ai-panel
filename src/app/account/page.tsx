'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { authClient } from '@/lib/auth/client';
import { PSU_BANK_OPTIONS } from '@/lib/rbi-factsheet';
import { PRICING_PACKS } from '@/lib/site-config';
import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle2,
  Loader2,
  LogOut,
  Receipt,
  Save,
  Sparkles,
} from 'lucide-react';

interface AccountResponse {
  user: {
    id: string;
    email: string;
    name: string | null;
    image: string | null;
  };
  profile: {
    userId: string;
    fullName: string | null;
    degree: string | null;
    stream: string | null;
    graduationYear: string | null;
    hometown: string | null;
    state: string | null;
    targetExam: string | null;
    preferredBank: string | null;
    drillCredits: number;
    fullMockCredits: number;
    creditsExpiresAt?: string | null;
  } | null;
  attempts: Array<{
    id: string;
    targetExam: string;
    sessionMode: string;
    drillSeat: number | null;
    overallScore: number;
    verdict: string;
    createdAt: string;
  }>;
  orders?: Array<{
    id: string;
    packId: string;
    amountPaise: number;
    currency: string;
    razorpayOrderId: string;
    razorpayPaymentId: string | null;
    creditedAt: string | null;
    createdAt: string;
  }>;
}

function getPackLabel(packId: string): string {
  return PRICING_PACKS.find((p) => p.id === packId)?.name ?? packId;
}

function formatIndianDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

function PaymentSuccessBanner() {
  const searchParams = useSearchParams();
  if (searchParams.get('payment') !== 'success') return null;

  const packId = searchParams.get('pack') || '';
  const paymentId = searchParams.get('paymentId');
  const packName = packId ? getPackLabel(packId) : 'Practice Pack';

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
      <div className="flex items-start gap-2.5">
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-semibold text-emerald-950">
            Payment successful — {packName} credits added to your account!
          </p>
          {paymentId && (
            <p className="text-emerald-800">
              Payment ID: <span className="font-mono font-medium">{paymentId}</span>
            </p>
          )}
        </div>
      </div>
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 self-start sm:self-center rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors shrink-0"
      >
        <span>Start Practice Interview</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </Link>
    </div>
  );
}

export default function AccountPage() {
  const router = useRouter();
  const [data, setData] = useState<AccountResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [creditsExpiryLabel, setCreditsExpiryLabel] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [degree, setDegree] = useState('');
  const [stream, setStream] = useState('');
  const [graduationYear, setGraduationYear] = useState('');
  const [hometown, setHometown] = useState('');
  const [stateName, setStateName] = useState('');
  const [targetExam, setTargetExam] = useState<'IBPS PO' | 'SBI PO'>('IBPS PO');
  const [preferredBank, setPreferredBank] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch('/api/account', { cache: 'no-store' });
        if (res.status === 401) {
          router.replace('/auth/sign-in?redirectTo=/account');
          return;
        }
        if (!res.ok) {
          throw new Error('Failed to load account');
        }
        const json = (await res.json()) as AccountResponse;
        if (!active) return;
        setData(json);
        if (json.profile) {
          setFullName(json.profile.fullName || json.user.name || '');
          setDegree(json.profile.degree || '');
          setStream(json.profile.stream || '');
          setGraduationYear(json.profile.graduationYear || '');
          setHometown(json.profile.hometown || '');
          setStateName(json.profile.state || '');
          setTargetExam(json.profile.targetExam === 'SBI PO' ? 'SBI PO' : 'IBPS PO');
          setPreferredBank(json.profile.preferredBank || '');
          const expiresAt = json.profile.creditsExpiresAt;
          if (expiresAt && new Date(expiresAt).getTime() > Date.now()) {
            setCreditsExpiryLabel(formatIndianDate(expiresAt));
          } else {
            setCreditsExpiryLabel(null);
          }
        }
      } catch (err: unknown) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load account');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [router]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);
    try {
      setSaving(true);
      const res = await fetch('/api/account', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          degree,
          stream,
          graduationYear,
          hometown,
          state: stateName,
          targetExam,
          preferredBank,
        }),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Failed to save profile');
      }
      const updated = await res.json();
      setData((prev) => (prev ? { ...prev, profile: updated.profile } : prev));
      setSavedNotice('Candidate DAF profile saved to Lakebase Postgres.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await authClient.signOut();
    router.push('/');
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-white text-[#18181B] flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <Suspense fallback={null}>
          <PaymentSuccessBanner />
        </Suspense>
        {loading ? (
          <div className="rounded-2xl border border-[#E4E4E7] p-10 flex items-center justify-center gap-2 text-sm text-[#52525B]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading your Merit account...</span>
          </div>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#71717A]">
                  Candidate Account
                </p>
                <h1 className="font-display text-2xl font-bold text-[#18181B] mt-0.5">
                  {data?.user.name || data?.user.email}
                </h1>
                <p className="text-xs text-[#52525B]">{data?.user.email}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/"
                  className="min-h-10 sm:min-h-0 inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
                >
                  <span>Open Interview Board</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="min-h-10 sm:min-h-0 inline-flex items-center gap-1.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] px-3 py-2 text-xs font-medium text-[#52525B] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[#E4E4E7] p-5 bg-white">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#52525B]">
                    Screening Drill Credits
                  </span>
                  <Sparkles className="w-4 h-4 text-[#4F46E5]" />
                </div>
                <p className="font-display text-3xl font-bold mt-2">
                  {data?.profile?.drillCredits ?? 1}
                </p>
                <p className="text-xs text-[#71717A] mt-1">
                  Single-seat Chairman / specialist drills
                </p>
              </div>

              <div className="rounded-2xl border border-[#E4E4E7] p-5 bg-white">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#52525B]">
                    Full 4-Member Board Credits
                  </span>
                  <Award className="w-4 h-4 text-[#0D9488]" />
                </div>
                <p className="font-display text-3xl font-bold mt-2">
                  {data?.profile?.fullMockCredits ?? 0}
                </p>
                <p className="text-xs text-[#71717A] mt-1">
                  {creditsExpiryLabel ? (
                    <span>Valid until {creditsExpiryLabel} · </span>
                  ) : null}
                  <Link href="/pricing" className="text-[#4F46E5] hover:underline">
                    View Starter &amp; Board Pass packs
                  </Link>
                </p>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {savedNotice && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{savedNotice}</span>
              </div>
            )}

            <form
              onSubmit={handleSaveProfile}
              className="rounded-2xl border border-[#E4E4E7] p-5 sm:p-6 space-y-4 bg-white"
            >
              <div>
                <h2 className="font-display text-lg font-bold text-[#18181B]">
                  Saved Candidate DAF Profile
                </h2>
                <p className="text-xs text-[#52525B]">
                  Stored securely in Neon Lakebase Postgres for your practice sessions.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#3F3F46]">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Candidate Name"
                    className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-base sm:text-sm focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#3F3F46]">
                    Target Exam
                  </label>
                  <select
                    value={targetExam}
                    onChange={(e) =>
                      setTargetExam(e.target.value === 'SBI PO' ? 'SBI PO' : 'IBPS PO')
                    }
                    className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-base sm:text-sm bg-white focus:border-[#4F46E5] focus:outline-none"
                  >
                    <option value="IBPS PO">IBPS PO</option>
                    <option value="SBI PO">SBI PO</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#3F3F46]">
                    Degree
                  </label>
                  <input
                    type="text"
                    value={degree}
                    onChange={(e) => setDegree(e.target.value)}
                    placeholder="e.g. B.Tech, B.Com"
                    className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-base sm:text-sm focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#3F3F46]">
                    Stream / Specialization
                  </label>
                  <input
                    type="text"
                    value={stream}
                    onChange={(e) => setStream(e.target.value)}
                    placeholder="e.g. Computer Science, Finance"
                    className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-base sm:text-sm focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#3F3F46]">
                    Graduation Year
                  </label>
                  <input
                    type="text"
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(e.target.value)}
                    placeholder="2024"
                    className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-base sm:text-sm focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#3F3F46]">
                    Preferred Bank
                  </label>
                  <select
                    value={preferredBank}
                    onChange={(e) => setPreferredBank(e.target.value)}
                    className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-base sm:text-sm bg-white focus:border-[#4F46E5] focus:outline-none"
                  >
                    <option value="">No preference / Any PSU Bank</option>
                    {PSU_BANK_OPTIONS.map((bank) => (
                      <option key={bank} value={bank}>
                        {bank}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#3F3F46]">
                    Hometown / District
                  </label>
                  <input
                    type="text"
                    value={hometown}
                    onChange={(e) => setHometown(e.target.value)}
                    placeholder="e.g. Lucknow"
                    className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-base sm:text-sm focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#3F3F46]">
                    State
                  </label>
                  <input
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="e.g. Uttar Pradesh"
                    className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-base sm:text-sm focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full sm:w-auto min-h-11 sm:min-h-0 justify-center inline-flex items-center gap-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Save DAF Profile</span>
                </button>
              </div>
            </form>

            <section className="rounded-2xl border border-[#E4E4E7] p-5 sm:p-6 space-y-3 bg-white">
              <h2 className="font-display text-lg font-bold text-[#18181B]">
                Recent Evaluation Attempts
              </h2>
              {!data?.attempts?.length ? (
                <p className="text-xs text-[#71717A]">
                  No completed mock interviews saved yet. Complete a session to record your 100-mark scorecard here.
                </p>
              ) : (
                <div className="divide-y divide-[#F4F4F5]">
                  {data.attempts.map((attempt) => (
                    <div
                      key={attempt.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[#18181B]">
                          {attempt.targetExam}
                        </span>{' '}
                        <span className="text-[#71717A]">
                          ·{' '}
                          {attempt.drillSeat
                            ? `Seat ${attempt.drillSeat} Drill`
                            : 'Full 4-Member Board'}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-semibold text-[#4F46E5]">
                          {attempt.overallScore}/100
                        </span>
                        <span className="text-[#52525B]">{attempt.verdict}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {data?.orders && data.orders.length > 0 && (
              <section className="rounded-2xl border border-[#E4E4E7] p-5 sm:p-6 space-y-3 bg-white">
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#4F46E5]" />
                  <h2 className="font-display text-lg font-bold text-[#18181B]">
                    Payment Receipts
                  </h2>
                </div>
                <div className="divide-y divide-[#F4F4F5]">
                  {data.orders.map((order) => (
                    <div
                      key={order.id}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[#18181B]">
                          {getPackLabel(order.packId)}
                        </span>
                        {order.razorpayPaymentId && (
                          <span className="text-[#71717A] font-mono ml-2">
                            {order.razorpayPaymentId}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-semibold text-[#18181B]">
                          ₹{Math.round(order.amountPaise / 100)}
                        </span>
                        <span className="text-[#71717A]">
                          {formatIndianDate(order.creditedAt || order.createdAt) || 'Paid'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
