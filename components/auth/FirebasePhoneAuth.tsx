'use client';

import { useEffect, useRef, useState } from 'react';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
} from 'firebase/auth';
import { Smartphone, Loader2, RotateCcw, Info } from 'lucide-react';
import { getFirebaseAuth, isFirebasePhoneConfigured } from '@/lib/firebase';
import { COUNTRY_CODES, normalizePhoneNumber } from '@/lib/auth-providers';
import { supabase } from '@/lib/supabase';

const RESEND_COOLDOWN_SECONDS = 60;

interface FirebasePhoneAuthProps {
  onAuthenticated?: (result: { needsOnboarding: boolean; phone: string }) => void;
}

export function FirebasePhoneAuth({ onAuthenticated }: FirebasePhoneAuthProps) {
  const firebaseReady = isFirebasePhoneConfigured();

  const [countryCode, setCountryCode] = useState('+91');
  const [rawPhone, setRawPhone] = useState('');
  const [normalizedPhone, setNormalizedPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const verifierRef = useRef<RecaptchaVerifier | null>(null);
  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const cooldownTimerRef = useRef<number | null>(null);

  function clearCooldownTimer() {
    if (cooldownTimerRef.current !== null) {
      window.clearInterval(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }
  }

  function clearVerifier() {
    if (verifierRef.current) {
      try {
        verifierRef.current.clear();
      } catch {
        // ignore clear errors on already-disposed verifier
      }
      verifierRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      clearCooldownTimer();
      clearVerifier();
    };
  }, []);

  function startCooldown() {
    clearCooldownTimer();
    setCooldown(RESEND_COOLDOWN_SECONDS);
    cooldownTimerRef.current = window.setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) {
          clearCooldownTimer();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }

  async function sendOtp(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const parsed = normalizePhoneNumber(countryCode, rawPhone);
    if (!parsed.ok) {
      setErrorMsg(parsed.error);
      return;
    }

    if (!firebaseReady) {
      setErrorMsg(
        'Firebase Mobile Auth is not configured yet. Add NEXT_PUBLIC_FIREBASE_* and SUPABASE_SERVICE_ROLE_KEY to .env.local (see .env.example).'
      );
      return;
    }

    const auth = getFirebaseAuth();
    if (!auth) {
      setErrorMsg('Firebase Auth could not initialize in this browser.');
      return;
    }

    setLoading(true);
    try {
      clearVerifier();
      const verifier = new RecaptchaVerifier(
        auth,
        'firebase-recaptcha-container',
        { size: 'invisible' }
      );
      verifierRef.current = verifier;

      const confirmation = await signInWithPhoneNumber(
        auth,
        parsed.e164,
        verifier
      );
      confirmationRef.current = confirmation;
      setNormalizedPhone(parsed.e164);
      setStep('otp');
      setOtp('');
      startCooldown();
      setInfoMsg(`SMS verification code sent to ${parsed.e164}.`);
    } catch (err) {
      clearVerifier();
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not send verification SMS. Please check your number and try again.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanCode = otp.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setErrorMsg('Please enter the 6-digit SMS verification code.');
      return;
    }

    if (!confirmationRef.current) {
      setErrorMsg('Verification session expired. Please request a new code.');
      setStep('phone');
      return;
    }

    setLoading(true);
    try {
      const credential = await confirmationRef.current.confirm(cleanCode);
      const idToken = await credential.user.getIdToken();

      const bridgeRes = await fetch('/api/auth/firebase-phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });

      const bridgeData = (await bridgeRes.json()) as {
        tokenHash?: string;
        needsOnboarding?: boolean;
        error?: string;
      };

      if (!bridgeRes.ok || !bridgeData.tokenHash) {
        setErrorMsg(
          bridgeData.error ||
            'Verified phone, but could not establish a HydCircle session.'
        );
        return;
      }

      const { error: otpErr } = await supabase.auth.verifyOtp({
        token_hash: bridgeData.tokenHash,
        type: 'magiclink',
      });

      if (otpErr) {
        setErrorMsg(otpErr.message);
        return;
      }

      clearCooldownTimer();
      clearVerifier();

      onAuthenticated?.({
        needsOnboarding: Boolean(bridgeData.needsOnboarding),
        phone: normalizedPhone,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Invalid or expired OTP code. Please try again.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }

  function handleChangeNumber() {
    clearCooldownTimer();
    clearVerifier();
    confirmationRef.current = null;
    setCooldown(0);
    setOtp('');
    setStep('phone');
    setErrorMsg(null);
    setInfoMsg(null);
  }

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--hc-text)]">
          <Smartphone className="w-4 h-4 text-[var(--hc-accent)]" />
          <span>Firebase Mobile OTP</span>
        </div>
        {!firebaseReady && (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 [html[data-mode=dark]_&]:text-amber-300 border border-amber-500/30">
            Setup needed
          </span>
        )}
      </div>

      {!firebaseReady && (
        <div
          role="status"
          className="flex items-start gap-2 text-xs px-3 py-2.5 rounded-xl bg-amber-500/12 border border-amber-500/30 text-amber-700 [html[data-mode=dark]_&]:text-amber-300"
        >
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="leading-relaxed">
            Add <code className="font-mono">NEXT_PUBLIC_FIREBASE_*</code> and{' '}
            <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> in{' '}
            <code className="font-mono">.env.local</code> (see{' '}
            <code className="font-mono">.env.example</code>) and enable Phone Sign-In in Firebase Console to send live SMS OTPs.
          </span>
        </div>
      )}

      {step === 'phone' ? (
        <form onSubmit={sendOtp} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-5">
              <label
                htmlFor="hc-country-code"
                className="block text-[11px] font-medium text-[var(--hc-muted)] mb-1"
              >
                Country Code
              </label>
              <select
                id="hc-country-code"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs font-semibold outline-none focus:border-[var(--hc-accent)]"
              >
                {COUNTRY_CODES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-7">
              <label
                htmlFor="hc-phone-input"
                className="block text-[11px] font-medium text-[var(--hc-muted)] mb-1"
              >
                Mobile Number
              </label>
              <input
                id="hc-phone-input"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                value={rawPhone}
                onChange={(e) => setRawPhone(e.target.value)}
                placeholder="98765 43210"
                className="w-full min-h-[44px] rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-sm outline-none focus:border-[var(--hc-accent)]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-[var(--hc-accent)] hover:opacity-90 disabled:opacity-60 text-white font-semibold py-2.5 rounded-xl text-sm transition cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? 'Sending OTP...' : 'Send SMS OTP'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--hc-muted)]">
              Code sent to{' '}
              <strong className="text-[var(--hc-text)]">{normalizedPhone}</strong>
            </span>
            <button
              type="button"
              onClick={handleChangeNumber}
              className="text-[var(--hc-accent)] font-semibold hover:underline cursor-pointer"
            >
              Change Number
            </button>
          </div>

          <div>
            <label
              htmlFor="hc-otp-input"
              className="block text-[11px] font-medium text-[var(--hc-muted)] mb-1"
            >
              6-Digit Verification Code
            </label>
            <input
              id="hc-otp-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              className="w-full min-h-[44px] tracking-[0.35em] text-center font-mono text-base font-bold rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 outline-none focus:border-[var(--hc-accent)]"
            />
          </div>

          <button
            type="submit"
            disabled={loading || otp.length !== 6}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-[var(--hc-accent)] hover:opacity-90 disabled:opacity-55 text-white font-semibold py-2.5 rounded-xl text-sm transition cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? 'Verifying...' : 'Verify & Continue'}
          </button>

          <button
            type="button"
            disabled={cooldown > 0 || loading}
            onClick={() => void sendOtp()}
            className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-xs font-semibold text-[var(--hc-muted)] hover:text-[var(--hc-text)] disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
          </button>
        </form>
      )}

      {infoMsg && (
        <p className="text-xs font-medium rounded-xl px-3 py-2 border bg-emerald-500/10 text-emerald-600 [html[data-mode=dark]_&]:text-emerald-300 border-emerald-500/25">
          {infoMsg}
        </p>
      )}

      {errorMsg && (
        <p className="text-xs font-medium rounded-xl px-3 py-2 border bg-rose-500/10 text-rose-600 [html[data-mode=dark]_&]:text-rose-300 border-rose-500/25">
          {errorMsg}
        </p>
      )}

      {/* Firebase invisible phone verification anchor */}
      <div id="firebase-recaptcha-container" />
    </div>
  );
}
