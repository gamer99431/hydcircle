'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { EmailOtpType } from '@supabase/supabase-js';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import BrandMark from '@/components/BrandMark';
import ThemeToggle from '@/components/ThemeToggle';
import { supabase } from '@/lib/supabase';
import {
  isProfileComplete,
  sanitizeInternalRedirect,
} from '@/lib/auth-providers';
import type { Profile } from '@/lib/types';

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [status, setStatus] = useState<'verifying' | 'recovery' | 'error'>(
    'verifying'
  );
  const [errorMessage, setErrorMessage] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function handleCallback() {
      const errorDesc =
        searchParams.get('error_description') || searchParams.get('error');
      if (errorDesc) {
        if (!cancelled) {
          setErrorMessage(errorDesc);
          setStatus('error');
        }
        return;
      }

      const code = searchParams.get('code');
      const tokenHash = searchParams.get('token_hash');
      const rawType = searchParams.get('type');
      const provider = searchParams.get('provider');
      const igUsername = searchParams.get('ig_username');
      const rawNext = searchParams.get('next');
      const safeNext = sanitizeInternalRedirect(rawNext, '/');
      const isRecoveryFlow = rawType === 'recovery';

      try {
        if (tokenHash) {
          const otpType: EmailOtpType =
            rawType === 'recovery' ||
            rawType === 'signup' ||
            rawType === 'email' ||
            rawType === 'invite'
              ? rawType
              : 'magiclink';

          const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: otpType,
          });
          if (error) throw error;
        } else if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        }

        if (isRecoveryFlow) {
          if (!cancelled) {
            setStatus('recovery');
          }
          return;
        }

        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session?.user) {
          if (!cancelled) {
            setErrorMessage(
              'Sign-in link expired or invalid. Please sign in again.'
            );
            setStatus('error');
          }
          return;
        }

        const { data: profileRow } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .maybeSingle();

        const complete = isProfileComplete(
          profileRow as Partial<Profile> | null
        );

        if (cancelled) return;

        if (complete) {
          router.replace(safeNext);
        } else {
          const nextParams = new URLSearchParams({ onboarding: '1' });
          if (provider) nextParams.set('provider', provider);
          if (igUsername) nextParams.set('ig_username', igUsername);
          if (safeNext !== '/') nextParams.set('next', safeNext);
          router.replace(`/signup?${nextParams.toString()}`);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Unable to complete sign-in. Please try again.'
          );
          setStatus('error');
        }
      }
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' && !cancelled) {
        setStatus('recovery');
      }
    });

    void handleCallback();

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [router, searchParams]);

  async function handlePasswordReset(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage('');

    if (newPassword.length < 6) {
      setErrorMessage('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setSavingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSavingPassword(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setPasswordSaved(true);
    setTimeout(() => {
      router.replace('/');
    }, 1200);
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-md safe-pt safe-px">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="inline-flex items-center">
            <BrandMark size="sm" />
          </Link>
          <ThemeToggle compact />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
          {status === 'verifying' && (
            <div className="flex flex-col items-center py-8 text-center">
              <Loader2 className="h-9 w-9 animate-spin text-[var(--accent-text)]" />
              <h1 className="mt-4 text-lg font-bold">
                Completing your CityCircle sign-in…
              </h1>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Setting up your secure session. This only takes a moment.
              </p>
            </div>
          )}

          {status === 'recovery' && (
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
                <KeyRound className="h-5 w-5" />
              </div>
              <h1 className="mt-3 text-xl font-bold">Set a new password</h1>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Choose a new password for your CityCircle account.
              </p>

              {passwordSaved ? (
                <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 p-3.5 text-sm font-medium text-[var(--success)]">
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                  <span>Password updated! Redirecting you to CityCircle…</span>
                </div>
              ) : (
                <form onSubmit={handlePasswordReset} className="mt-5 space-y-4">
                  {errorMessage && (
                    <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-sm text-[var(--danger)]">
                      {errorMessage}
                    </div>
                  )}

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      New Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Min. 6 characters"
                        required
                        minLength={6}
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 pr-11 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? 'Hide password' : 'Show password'
                        }
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text)]"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Confirm New Password
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      required
                      minLength={6}
                      className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="min-h-[44px] w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    {savingPassword ? 'Updating password…' : 'Save new password'}
                  </button>
                </form>
              )}
            </div>
          )}

          {status === 'error' && (
            <div className="py-4 text-center">
              <h1 className="text-lg font-bold text-[var(--danger)]">
                Could not complete sign-in
              </h1>
              <p className="mt-2 text-sm text-[var(--text-muted)]">
                {errorMessage}
              </p>
              <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                <Link
                  href="/signup?mode=login"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-contrast)]"
                >
                  Back to Log In
                </Link>
                <Link
                  href="/"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-5 text-sm font-semibold text-[var(--text)]"
                >
                  Go Home
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-[var(--text)]">
          <Loader2 className="h-8 w-8 animate-spin text-[var(--accent-text)]" />
        </div>
      }
    >
      <AuthCallbackContent />
    </Suspense>
  );
}
