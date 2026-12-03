'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { authClient } from '@/lib/auth/client';
import { AlertCircle, ArrowRight, CheckCircle2, Loader2 } from 'lucide-react';

type AuthView = 'sign-in' | 'sign-up' | 'forgot-password' | 'reset-password';

function resolveSafeRedirect(raw: string | null): string {
  if (!raw) return '/account';
  if (!raw.startsWith('/') || raw.startsWith('//')) return '/account';
  return raw;
}

function normalizeView(raw: string | undefined): AuthView {
  switch (raw) {
    case 'sign-up':
      return 'sign-up';
    case 'forgot-password':
      return 'forgot-password';
    case 'reset-password':
      return 'reset-password';
    default:
      return 'sign-in';
  }
}

function AuthFormContent() {
  const params = useParams<{ path?: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();

  const view = normalizeView(params?.path);
  const safeRedirect = useMemo(
    () => resolveSafeRedirect(searchParams.get('redirectTo') || searchParams.get('callbackUrl')),
    [searchParams]
  );
  const resetToken = searchParams.get('token') || '';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    try {
      setGoogleLoading(true);
      const res = await authClient.signIn.social({
        provider: 'google',
        callbackURL: safeRedirect,
      });
      if (res?.error) {
        setError(res.error.message || 'Unable to start Google Sign-In.');
        setGoogleLoading(false);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to start Google Sign-In.');
      setGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    try {
      setLoading(true);

      if (view === 'sign-in') {
        const res = await authClient.signIn.email({
          email: email.trim(),
          password,
        });
        if (res.error) {
          setError(res.error.message || 'Invalid email or password.');
          return;
        }
        router.push(safeRedirect);
        router.refresh();
        return;
      }

      if (view === 'sign-up') {
        if (password.length < 8) {
          setError('Password must be at least 8 characters long.');
          return;
        }
        const res = await authClient.signUp.email({
          name: name.trim() || email.trim().split('@')[0],
          email: email.trim(),
          password,
        });
        if (res.error) {
          setError(res.error.message || 'Could not create account.');
          return;
        }
        router.push(safeRedirect);
        router.refresh();
        return;
      }

      if (view === 'forgot-password') {
        const res = await authClient.requestPasswordReset({
          email: email.trim(),
          redirectTo: `${window.location.origin}/auth/reset-password`,
        });
        if (res.error) {
          setError(res.error.message || 'Could not send reset email.');
          return;
        }
        setNotice(
          'If an account exists for that email, a password reset link has been sent.'
        );
        return;
      }

      if (view === 'reset-password') {
        if (!resetToken) {
          setError('Missing password reset token. Open the full reset link from your email.');
          return;
        }
        if (password.length < 8) {
          setError('New password must be at least 8 characters long.');
          return;
        }
        if (password !== confirmPassword) {
          setError('Passwords do not match.');
          return;
        }
        const res = await authClient.resetPassword({
          newPassword: password,
          token: resetToken,
        });
        if (res.error) {
          setError(res.error.message || 'Unable to reset password.');
          return;
        }
        setNotice('Password updated. You can sign in now.');
        setTimeout(() => {
          router.push('/auth/sign-in');
        }, 1000);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication request failed.');
    } finally {
      setLoading(false);
    }
  };

  const title =
    view === 'sign-up'
      ? 'Create your Merit account'
      : view === 'forgot-password'
      ? 'Reset your password'
      : view === 'reset-password'
      ? 'Set a new password'
      : 'Sign in to Merit';

  const subtitle =
    view === 'sign-up'
      ? 'Includes 1 free Chairman screening drill and saved evaluation scorecards.'
      : view === 'forgot-password'
      ? 'Enter your email address and we will send a password reset link.'
      : view === 'reset-password'
      ? 'Choose a new password of at least 8 characters.'
      : 'Access your interview board, DAF profile, and saved scorecards.';

  return (
    <div
      className="min-h-screen bg-white text-[#18181B] flex flex-col"
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 50% -15%, rgba(129, 140, 248, 0.14), rgba(251, 146, 60, 0.08) 42%, rgba(255,255,255,0) 70%)',
      }}
    >
      <SiteHeader showStartCta={false} />

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-[#E4E4E7] bg-white p-6 sm:p-7 shadow-[0_8px_30px_rgba(24,24,27,0.06)] space-y-5">
          <div className="space-y-1.5 text-center">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B]">
              {title}
            </h1>
            <p className="text-xs text-[#52525B] leading-relaxed">{subtitle}</p>
          </div>

          {(view === 'sign-in' || view === 'sign-up') && (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={googleLoading || loading}
                className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#FAFAFA] text-sm font-semibold text-[#18181B] transition-colors cursor-pointer disabled:opacity-60"
              >
                {googleLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                )}
                <span>Continue with Google</span>
              </button>

              <div className="relative flex items-center">
                <div className="flex-1 border-t border-[#E4E4E7]" />
                <span className="px-3 text-[11px] uppercase tracking-wider text-[#71717A]">
                  or with email
                </span>
                <div className="flex-1 border-t border-[#E4E4E7]" />
              </div>
            </>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-3.5">
            {view === 'sign-up' && (
              <div className="space-y-1">
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-medium text-[#3F3F46]"
                >
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Sharma"
                  autoComplete="name"
                  required
                  className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#4F46E5] focus:outline-none"
                />
              </div>
            )}

            {view !== 'reset-password' && (
              <div className="space-y-1">
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-[#3F3F46]"
                >
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                  className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#4F46E5] focus:outline-none"
                />
              </div>
            )}

            {view !== 'forgot-password' && (
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-[#3F3F46]"
                  >
                    {view === 'reset-password' ? 'New Password' : 'Password'}
                  </label>
                  {view === 'sign-in' && (
                    <Link
                      href="/auth/forgot-password"
                      className="text-[11px] font-medium text-[#4F46E5] hover:underline"
                    >
                      Forgot password?
                    </Link>
                  )}
                </div>
                <input
                  id="auth-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  autoComplete={view === 'sign-in' ? 'current-password' : 'new-password'}
                  required
                  className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#4F46E5] focus:outline-none"
                />
              </div>
            )}

            {view === 'reset-password' && (
              <div className="space-y-1">
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-medium text-[#3F3F46]"
                >
                  Confirm New Password
                </label>
                <input
                  id="auth-confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  required
                  className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#4F46E5] focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_2px_0_#000] active:translate-y-0.5 transition cursor-pointer disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>
                    {view === 'sign-up'
                      ? 'Create account'
                      : view === 'forgot-password'
                      ? 'Send reset link'
                      : view === 'reset-password'
                      ? 'Update password'
                      : 'Sign in'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="pt-2 border-t border-[#F4F4F5] text-center text-xs text-[#52525B]">
            {view === 'sign-in' ? (
              <>
                New to Merit?{' '}
                <Link
                  href={`/auth/sign-up?redirectTo=${encodeURIComponent(safeRedirect)}`}
                  className="font-semibold text-[#4F46E5] hover:underline"
                >
                  Create an account
                </Link>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <Link
                  href={`/auth/sign-in?redirectTo=${encodeURIComponent(safeRedirect)}`}
                  className="font-semibold text-[#4F46E5] hover:underline"
                >
                  Sign in
                </Link>
              </>
            )}
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center text-xs text-[#71717A]">
          Loading sign-in...
        </div>
      }
    >
      <AuthFormContent />
    </Suspense>
  );
}
