'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { authClient } from '@/lib/auth/client';
import { CandidateProfile, EMPTY_CANDIDATE_PROFILE, EvaluationReport } from '@/lib/types';

export interface AccountProfile {
  userId: string;
  fullName: string | null;
  degree: string | null;
  stream: string | null;
  graduationYear: string | null;
  hometown: string | null;
  state: string | null;
  targetExam: string | null;
  preferredBank: string | null;
  careerStatus?: string | null;
  gapOrWorkDetails?: string | null;
  hobbies?: string | null;
  resumeHighlights?: string | null;
  languagePref?: string | null;
  sessionMode?: string | null;
  boardTemperament?: string | null;
  isPaid?: boolean;
  drillCredits: number;
  fullMockCredits: number;
  creditsExpiresAt?: string | null;
}

export interface AccountAttempt {
  id: string;
  targetExam: string;
  sessionMode: string;
  drillSeat: number | null;
  overallScore: number;
  verdict: string;
  reportJson?: EvaluationReport | null;
  createdAt: string;
}

export interface AccountOrder {
  id: string;
  packId: string;
  amountPaise: number;
  currency: string;
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  creditedAt: string | null;
  createdAt: string;
}

export interface AccountData {
  user: {
    id: string;
    email: string;
    name: string | null;
    image: string | null;
  };
  profile: AccountProfile | null;
  attempts: AccountAttempt[];
  orders?: AccountOrder[];
}

export function isDafComplete(profile: AccountProfile | null | undefined): boolean {
  return Boolean(
    profile?.fullName?.trim() &&
      profile?.degree?.trim() &&
      profile?.hometown?.trim()
  );
}

export function hasActivePaidCredits(profile: AccountProfile | null | undefined): boolean {
  if (!profile || profile.fullMockCredits <= 0) return false;
  if (!profile.creditsExpiresAt) return true;
  const expiresMs = new Date(profile.creditsExpiresAt).getTime();
  return Number.isNaN(expiresMs) || expiresMs > Date.now();
}

export function mapAccountProfileToCandidateProfile(
  profile: AccountProfile | null | undefined,
  fallbackName?: string | null
): CandidateProfile {
  if (!profile) {
    return {
      ...EMPTY_CANDIDATE_PROFILE,
      name: fallbackName?.trim() || '',
    };
  }

  const targetExam = profile.targetExam === 'SBI PO' ? 'SBI PO' : 'IBPS PO';
  const careerStatus =
    profile.careerStatus === 'gap' || profile.careerStatus === 'working'
      ? profile.careerStatus
      : 'fresher';
  const languagePref =
    profile.languagePref === 'hinglish' || profile.languagePref === 'hindi'
      ? profile.languagePref
      : 'english';
  const sessionMode = profile.sessionMode === 'quick' ? 'quick' : 'full';
  const boardTemperament = profile.boardTemperament === 'stress' ? 'stress' : 'standard';

  return {
    ...EMPTY_CANDIDATE_PROFILE,
    name: profile.fullName?.trim() || fallbackName?.trim() || '',
    degree: profile.degree?.trim() || '',
    stream: profile.stream?.trim() || '',
    graduationYear: profile.graduationYear?.trim() || '',
    hometown: profile.hometown?.trim() || '',
    state: profile.state?.trim() || '',
    targetExam,
    preferredBank: profile.preferredBank?.trim() || '',
    careerStatus,
    gapOrWorkDetails: profile.gapOrWorkDetails?.trim() || '',
    hobbies: profile.hobbies?.trim() || '',
    resumeHighlights: profile.resumeHighlights?.trim() || undefined,
    languagePref,
    sessionMode,
    boardTemperament,
    includeCurrentAffairs: true,
    drillSeat: null,
  };
}

interface AccountContextValue {
  account: AccountData | null;
  loading: boolean;
  refreshAccount: () => Promise<AccountData | null>;
  updateProfileOptimistic: (profile: AccountProfile) => void;
  hasSavedDaf: boolean;
  hasPaidCredits: boolean;
}

const AccountContext = createContext<AccountContextValue>({
  account: null,
  loading: false,
  refreshAccount: async () => null,
  updateProfileOptimistic: () => {},
  hasSavedDaf: false,
  hasPaidCredits: false,
});

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const [account, setAccount] = useState<AccountData | null>(null);
  const [loading, setLoading] = useState(false);
  const fetchedUserIdRef = useRef<string | null>(null);

  const fetchAccountData = useCallback(async (): Promise<AccountData | null> => {
    try {
      setLoading(true);
      const res = await fetch('/api/account', { cache: 'no-store' });
      if (!res.ok) {
        return null;
      }
      const json = (await res.json()) as AccountData;
      setAccount(json);
      return json;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (sessionPending) return;

    if (!userId) {
      fetchedUserIdRef.current = null;
      queueMicrotask(() => {
        setAccount(null);
        setLoading(false);
      });
      return;
    }

    if (fetchedUserIdRef.current === userId) {
      return;
    }

    fetchedUserIdRef.current = userId;
    queueMicrotask(() => {
      void fetchAccountData();
    });
  }, [userId, sessionPending, fetchAccountData]);

  const updateProfileOptimistic = useCallback((profile: AccountProfile) => {
    setAccount((prev) => (prev ? { ...prev, profile } : prev));
  }, []);

  const hasSavedDaf = useMemo(
    () => isDafComplete(account?.profile),
    [account?.profile]
  );

  const hasPaidCredits = useMemo(
    () => hasActivePaidCredits(account?.profile),
    [account?.profile]
  );

  const value = useMemo<AccountContextValue>(
    () => ({
      account,
      loading,
      refreshAccount: fetchAccountData,
      updateProfileOptimistic,
      hasSavedDaf,
      hasPaidCredits,
    }),
    [account, loading, fetchAccountData, updateProfileOptimistic, hasSavedDaf, hasPaidCredits]
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountContextValue {
  return useContext(AccountContext);
}
