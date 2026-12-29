'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
} from 'firebase/auth';
import { Loader2, Phone, RefreshCw, ShieldCheck } from 'lucide-react';
import { getFirebaseAuth, isFirebasePhoneConfigured } from '@/lib/firebase';
import { COUNTRY_CODES, normalizePhoneNumber } from '@/lib/auth-providers';
import { supabase } from '@/lib/supabase';

interface FirebasePhoneAuthProps {
  onSwitchToEmail?: () => void;
}

export default function FirebasePhoneAuth({
  onSwitchToEmail,
}: FirebasePhoneAuthProps) {
  const router = useRouter();
  const verifierDomId = useId().replace(/:/g, '_');

  const phoneConfigured = isFirebasePhoneConfigured();

  const [countryCode, setCountryCode] = useState('+91');
  const [phoneInput, setPhoneInput] = useState('');
  const [formattedE164, setFormattedE164] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [cooldown, setCooldown] = useState(0);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');

  const verifierRef = useRef<RecaptchaVerifier | null>(null);
  const confirmationRef = useRef<ConfirmationResult | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    return () => {
      if (verifierRef.current) {
        verifierRef.current.clear();
        verifierRef.current = null;
      }
    };
  }, []);

  async function requestOtp(e?: React.FormEvent) {
    e?.preventDefault();
    setError('');

    if (!phoneConfigured) return;

    const normalized = normalizePhoneNumber(countryCode, phoneInput);
    if (!normalized.ok) {
      setError(normalized.error);
      return;
    }

    const auth = getFirebaseAuth();
    if (!auth) {
      setError('Phone verification is not available right now.');
      return;
    }

    setSending(true);
    try {
      if (verifierRef.current) {
        verifierRef.current.clear();
        verifierRef.current = null;
      }

      const verifier = new RecaptchaVerifier(
        auth,
        `hc-phone-verifier-${verifierDomId}`,
        { size: 'invisible' }
      );
      verifierRef.current = verifier;

      const confirmation = await signInWithPhoneNumber(
        auth,
        normalized.e164,
        verifier
      );
      confirmationRef.current = confirmation;
      setFormattedE164(normalized.e164);
      setOtpCode('');
      setStep('otp');
      setCooldown(60);
    } catch (err) {
      if (verifierRef.current) {
        verifierRef.current.clear();
        verifierRef.current = null;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Could not send SMS code. Please check your number and try again.'
      );
    } finally {
      setSending(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    const cleanOtp = otpCode.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setError('Enter the 6-digit SMS verification code.');
      return;
    }

    if (!confirmationRef.current) {
      setError('Session expired. Please request a new SMS code.');
      setStep('phone');
      return;
    }

    setVerifying(true);
    try {
      const credential = await confirmationRef.current.confirm(cleanOtp);
      const idToken = await credential.user.getIdToken();

      const res = await fetch('/api/auth/firebase-phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });

      const payload = (await res.json()) as {
        tokenHash?: string;
        needsOnboarding?: boolean;
        error?: string;
      };

      if (!res.ok || !payload.tokenHash) {
        throw new Error(
          payload.error || 'Could not establish your CityCircle session.'
        );
      }

      const { error: otpError } = await supabase.auth.verifyOtp({
        token_hash: payload.tokenHash,
        type: 'magiclink',
      });

      if (otpError) {
        throw otpError;
      }

      if (payload.needsOnboarding) {
        router.replace('/signup?onboarding=1&provider=phone');
      } else {
        router.replace('/');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Invalid or expired verification code. Please try again.'
      );
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="space-y-4">
      <div id={`hc-phone-verifier-${verifierDomId}`} />

      {!phoneConfigured && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-3 text-sm text-[var(--text-muted)]">
          <p className="font-semibold text-[var(--text)]">
            Phone OTP coming soon
          </p>
          <p className="mt-0.5 text-xs">
            SMS login is being rolled out. Please use Email sign-in for instant
            access today.
          </p>
          {onSwitchToEmail && (
            <button
              type="button"
              onClick={onSwitchToEmail}
              className="mt-2 inline-flex min-h-[36px] items-center rounded-lg bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent-text)] hover:opacity-90 cursor-pointer"
            >
              Switch to Email sign-in
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      {step === 'phone' ? (
        <form onSubmit={(e) => void requestOtp(e)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Mobile Number
            </label>
            <div className="flex gap-2">
              <select
                aria-label="Country code"
                value={countryCode}
                disabled={!phoneConfigured || sending}
                onChange={(e) => setCountryCode(e.target.value)}
                className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-sm font-medium text-[var(--text)] outline-none focus:border-[var(--accent)] disabled:opacity-60"
              >
                {COUNTRY_CODES.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.flag} {opt.code}
                  </option>
                ))}
              </select>

              <input
                type="tel"
                inputMode="tel"
                value={phoneInput}
                disabled={!phoneConfigured || sending}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder={
                  countryCode === '+91' ? '98765 43210' : 'Mobile number'
                }
                className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)] disabled:opacity-60"
              />
            </div>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              Your phone number stays strictly private and is never shown on
              your public profile.
            </p>
          </div>

          <button
            type="submit"
            disabled={!phoneConfigured || sending}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
          >
            {sending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Sending SMS OTP…</span>
              </>
            ) : (
              <>
                <Phone className="h-4 w-4" />
                <span>
                  {phoneConfigured ? 'Send SMS OTP' : 'Phone OTP coming soon'}
                </span>
              </>
            )}
          </button>
        </form>
      ) : (
        <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-4">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-xs">
            <span className="text-[var(--text-muted)]">
              Code sent to{' '}
              <strong className="text-[var(--text)]">{formattedE164}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setStep('phone');
                setOtpCode('');
                setError('');
              }}
              className="font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              Change number
            </button>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              6-Digit Verification Code
            </label>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otpCode}
              onChange={(e) =>
                setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
              }
              placeholder="123456"
              className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 text-center text-lg font-bold tracking-[0.35em] text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <button
            type="submit"
            disabled={verifying || otpCode.length !== 6}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            {verifying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Verifying…</span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" />
                <span>Verify &amp; Continue</span>
              </>
            )}
          </button>

          <div className="text-center">
            <button
              type="button"
              disabled={cooldown > 0 || sending}
              onClick={() => void requestOtp()}
              className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)] disabled:text-[var(--text-muted)] cursor-pointer disabled:cursor-not-allowed"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>
                {cooldown > 0
                  ? `Resend code in ${cooldown}s`
                  : 'Resend SMS code'}
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
