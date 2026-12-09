'use client';

import { Suspense, useEffect, useState, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Upload,
  ArrowLeft,
  Eye,
  EyeOff,
  Mail,
  Smartphone,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { ensureUserProfile } from '@/lib/profile';
import { AVATARS, INTERESTS } from '@/lib/constants';
import { fileToCompressedDataUrl } from '@/lib/media';
import { isProfileComplete } from '@/lib/auth-providers';
import type { AuthProvider, Profile } from '@/lib/types';
import { SocialAuthButtons } from '@/components/auth/SocialAuthButtons';
import { FirebasePhoneAuth } from '@/components/auth/FirebasePhoneAuth';
import { ProfileOnboarding } from '@/components/auth/ProfileOnboarding';

const AUTH_ERROR_LABELS: Record<string, string> = {
  instagram_not_configured:
    'Instagram OAuth is not configured yet. Add INSTAGRAM_CLIENT_ID, INSTAGRAM_CLIENT_SECRET, and SUPABASE_SERVICE_ROLE_KEY in .env.local (see .env.example).',
  instagram_cancelled: 'Instagram sign-in was cancelled.',
  instagram_csrf_invalid:
    'Instagram sign-in session check failed (CSRF mismatch). Please try again.',
  instagram_missing_code: 'Instagram did not return an authorization code.',
  instagram_token_exchange_failed:
    'Could not exchange Instagram authorization code. Check your Meta app credentials.',
  instagram_token_missing: 'Instagram access token was missing in response.',
  instagram_profile_failed: 'Could not read your Instagram profile.',
  instagram_profile_incomplete: 'Instagram profile response was incomplete.',
  instagram_bridge_failed:
    'Instagram sign-in could not establish a HydCircle session. Verify SUPABASE_SERVICE_ROLE_KEY.',
  session_not_found: 'Your sign-in session expired. Please sign in again.',
};

function SignUpView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fileRef = useRef<HTMLInputElement>(null);

  const initialAuthErrorCode = searchParams.get('auth_error') || '';
  const onboardingParam = searchParams.get('onboarding') === '1';
  const providerParam = (searchParams.get('provider') || '') as AuthProvider | '';
  const igUserParam = searchParams.get('ig_user') || '';

  const [dismissedAuthError, setDismissedAuthError] = useState(false);
  const [onboardingSession, setOnboardingSession] = useState<{
    userId: string;
    provider: AuthProvider;
    fullName: string;
    username: string;
    dob: string;
    gender: string;
    phone: string | null;
    instagramId: string | null;
    instagramHandle: string;
    linkedin: string;
    reddit: string;
    facebook: string;
    avatarEmoji: string;
    avatarUrl: string | null;
    interests: string[];
  } | null>(null);
  const [checkingOnboarding, setCheckingOnboarding] = useState(onboardingParam);

  const [authMethod, setAuthMethod] = useState<'email' | 'phone'>('email');
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [dob, setDob] = useState('2000-01-15');
  const [gender, setGender] = useState('Prefer not to say');
  const [avatarEmoji, setAvatarEmoji] = useState('🦊');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [interests, setInterests] = useState<string[]>(['food', 'tech']);
  const [status, setStatus] = useState('');
  const [statusType, setStatusType] = useState<'error' | 'info'>('error');
  const [loading, setLoading] = useState(false);

  const callbackErrorBanner =
    !dismissedAuthError && initialAuthErrorCode
      ? AUTH_ERROR_LABELS[initialAuthErrorCode] ||
        `Authentication error: ${initialAuthErrorCode}`
      : null;

  useEffect(() => {
    let active = true;

    async function checkSignedInOnboarding() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;

      if (!user) {
        setOnboardingSession(null);
        setCheckingOnboarding(false);
        return;
      }

      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (!active) return;

      const profile = (profileData as Profile | null) ?? null;

      if (isProfileComplete(profile) && !onboardingParam) {
        router.replace('/');
        router.refresh();
        return;
      }

      const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
      const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>;
      const rawProvider =
        providerParam ||
        profile?.auth_provider ||
        (typeof meta.auth_provider === 'string' ? meta.auth_provider : '') ||
        (typeof appMeta.provider === 'string' ? appMeta.provider : '') ||
        'email';

      const normalizedProvider: AuthProvider =
        rawProvider === 'phone' ||
        rawProvider === 'google' ||
        rawProvider === 'facebook' ||
        rawProvider === 'instagram'
          ? rawProvider
          : 'email';

      const metaFullName =
        (typeof meta.full_name === 'string' && meta.full_name) ||
        (typeof meta.name === 'string' && meta.name) ||
        '';
      const metaIgUser =
        igUserParam ||
        (typeof meta.instagram_username === 'string' ? meta.instagram_username : '') ||
        profile?.socials?.instagram ||
        '';
      const metaAvatar =
        profile?.avatar_url ??
        (typeof meta.avatar_url === 'string' ? meta.avatar_url : null) ??
        (typeof meta.picture === 'string' ? meta.picture : null);
      const metaPhone =
        profile?.phone ??
        user.phone ??
        (typeof meta.phone === 'string' ? meta.phone : null);
      const metaIgId =
        profile?.instagram_id ??
        (typeof meta.instagram_id === 'string' ? meta.instagram_id : null);

      setOnboardingSession({
        userId: user.id,
        provider: normalizedProvider,
        fullName: profile?.full_name || metaFullName,
        username: profile?.username || metaIgUser.replace(/^@+/, ''),
        dob: profile?.dob || '',
        gender: profile?.gender || 'Prefer not to say',
        phone: metaPhone,
        instagramId: metaIgId,
        instagramHandle: metaIgUser,
        linkedin: profile?.socials?.linkedin || '',
        reddit: profile?.socials?.reddit || '',
        facebook: profile?.socials?.facebook || '',
        avatarEmoji: profile?.avatar_emoji || '🦊',
        avatarUrl: metaAvatar,
        interests:
          profile?.interests && profile.interests.length > 0
            ? profile.interests
            : ['food', 'tech'],
      });
      setCheckingOnboarding(false);
    }

    void checkSignedInOnboarding();

    return () => {
      active = false;
    };
  }, [router, onboardingParam, providerParam, igUserParam]);

  function toggleInterest(id: string) {
    setInterests((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await fileToCompressedDataUrl(file, 256);
      setAvatarUrl(dataUrl);
    } catch {
      setStatusType('error');
      setStatus('Could not process that image. Please try another photo.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setStatus('');

    if (mode === 'login') {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        setLoading(false);
        setStatusType('error');
        return setStatus(error.message);
      }
      if (data.user) {
        await ensureUserProfile(data.user);
      }
      setLoading(false);
      router.push('/');
      router.refresh();
      return;
    }

    const cleanUser = username
      .trim()
      .replace(/^@+/, '')
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .toLowerCase();

    if (cleanUser.length < 3) {
      setLoading(false);
      setStatusType('error');
      return setStatus(
        'Username must be at least 3 characters (letters, numbers, or _).'
      );
    }

    // 1. Create Supabase Auth account
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName.trim(),
          username: cleanUser,
          auth_provider: 'email',
        },
      },
    });

    if (error) {
      setLoading(false);
      setStatusType('error');
      return setStatus(error.message);
    }

    if (!data.user) {
      setLoading(false);
      setStatusType('info');
      return setStatus(
        'Check your inbox to verify your email, then log in to HydCircle!'
      );
    }

    // 2. Save public @username, private full_name, DOB, gender, avatar & interests
    const { error: profileErr } = await supabase.from('profiles').upsert({
      id: data.user.id,
      full_name: fullName.trim(),
      username: cleanUser,
      dob,
      gender,
      avatar_emoji: avatarEmoji,
      avatar_url: avatarUrl,
      interests: interests.length > 0 ? interests : ['food', 'tech'],
      presence: 'online',
      account_privacy: 'public',
      dm_policy: 'requests',
      auth_provider: 'email',
      profile_completed: true,
    });

    setLoading(false);
    if (profileErr) {
      if (!data.session) {
        setStatusType('info');
        return setStatus(
          'Account created! Check your email to verify, or disable "Confirm email" in Supabase Auth settings for instant sign-up.'
        );
      }
      setStatusType('error');
      return setStatus(profileErr.message);
    }

    router.push('/');
    router.refresh();
  }

  return (
    <main className="min-h-screen bg-[var(--hc-bg)] text-[var(--hc-text)] flex flex-col items-center justify-center p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] overflow-x-clip">
      <div className="w-full max-w-md mb-4 flex items-center justify-between">
        <Link
          href="/"
          className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-medium text-[var(--hc-muted)] hover:text-[var(--hc-text)] transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to HydCircle
        </Link>
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-bold text-[var(--hc-text)]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/hydcircle-emblem.png"
            alt="HydCircle"
            className="w-7 h-7 object-contain hc-logo-img"
          />
          HydCircle
        </Link>
      </div>

      <div className="w-full max-w-md bg-[var(--hc-surface)] rounded-2xl border border-[var(--hc-border)] p-5 sm:p-6 shadow-sm space-y-5">
        {checkingOnboarding ? (
          <div className="py-10 text-center text-xs text-[var(--hc-muted)]">
            Preparing your HydCircle profile setup...
          </div>
        ) : onboardingSession ? (
          <ProfileOnboarding
            userId={onboardingSession.userId}
            initialProvider={onboardingSession.provider}
            initialFullName={onboardingSession.fullName}
            initialUsername={onboardingSession.username}
            initialDob={onboardingSession.dob}
            initialGender={onboardingSession.gender}
            initialPhone={onboardingSession.phone}
            initialInstagramId={onboardingSession.instagramId}
            initialInstagramHandle={onboardingSession.instagramHandle}
            initialLinkedin={onboardingSession.linkedin}
            initialReddit={onboardingSession.reddit}
            initialFacebook={onboardingSession.facebook}
            initialAvatarEmoji={onboardingSession.avatarEmoji}
            initialAvatarUrl={onboardingSession.avatarUrl}
            initialInterests={onboardingSession.interests}
            onCompleted={() => {
              router.replace('/');
              router.refresh();
            }}
            onSignOut={async () => {
              await supabase.auth.signOut();
              setOnboardingSession(null);
              router.replace('/signup');
            }}
          />
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              {authMethod === 'phone'
                ? 'Mobile Sign In'
                : mode === 'signup'
                  ? 'Join HydCircle'
                  : 'Welcome back'}
            </h1>
            <p className="text-xs text-[var(--hc-muted)] mt-0.5">
              {authMethod === 'phone'
                ? 'Verify your mobile number via Firebase SMS OTP.'
                : mode === 'signup'
                  ? 'Your real name stays private — only @username is public.'
                  : 'Log in to your Hyderabad community account.'}
            </p>
          </div>
          {authMethod === 'email' && (
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'signup' ? 'login' : 'signup');
                setStatus('');
              }}
              className="min-h-[44px] px-2 text-xs font-semibold text-[var(--hc-accent)] hover:underline shrink-0 cursor-pointer"
            >
              {mode === 'signup' ? 'Have an account?' : 'Create account'}
            </button>
          )}
        </div>

        {/* Dismissible Callback Error Banner */}
        {callbackErrorBanner && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2 text-xs px-3 py-2.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-600 [html[data-mode=dark]_&]:text-rose-300"
          >
            <span className="leading-relaxed">{callbackErrorBanner}</span>
            <button
              type="button"
              onClick={() => setDismissedAuthError(true)}
              aria-label="Dismiss authentication error"
              className="p-0.5 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Auth Method Switcher: Email vs Mobile OTP (+91) */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
          <button
            type="button"
            onClick={() => setAuthMethod('email')}
            className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              authMethod === 'email'
                ? 'bg-[var(--hc-accent)] text-white shadow-xs'
                : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Email</span>
          </button>
          <button
            type="button"
            onClick={() => setAuthMethod('phone')}
            className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              authMethod === 'phone'
                ? 'bg-[var(--hc-accent)] text-white shadow-xs'
                : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Phone OTP (+91)</span>
          </button>
        </div>

        {/* Primary Auth Panel: Email OR Firebase Mobile OTP */}
        {authMethod === 'phone' ? (
          <FirebasePhoneAuth
            onAuthenticated={({ needsOnboarding }) => {
              if (needsOnboarding) {
                router.replace('/signup?onboarding=1&provider=phone');
              } else {
                router.replace('/');
                router.refresh();
              }
            }}
          />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div className="flex items-center gap-3 p-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
                  <div className="w-14 h-14 rounded-2xl bg-[var(--hc-accent)] text-white text-2xl flex items-center justify-center overflow-hidden shrink-0">
                    {avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarUrl}
                        alt="Avatar preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      avatarEmoji
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarUrl(null);
                        setAvatarEmoji(
                          AVATARS[Math.floor(Math.random() * AVATARS.length)]
                        );
                      }}
                      className="min-h-[40px] text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] hover:border-[var(--hc-accent)] transition cursor-pointer"
                    >
                      🎲 Random Icon
                    </button>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="min-h-[40px] inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] hover:border-[var(--hc-accent)] transition cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Photo
                    </button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--hc-muted)] mb-1">
                      Full Name (private)
                    </label>
                    <input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                      placeholder="Aarav Reddy"
                      className="w-full min-h-[44px] rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-sm outline-none focus:border-[var(--hc-accent)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--hc-muted)] mb-1">
                      @Username (public)
                    </label>
                    <input
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                      placeholder="biryani_dev"
                      className="w-full min-h-[44px] rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-sm outline-none focus:border-[var(--hc-accent)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--hc-muted)] mb-1">
                      Date of Birth
                    </label>
                    <input
                      type="date"
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      required
                      className="w-full min-h-[44px] rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--hc-muted)] mb-1">
                      Gender
                    </label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
                    >
                      <option>Male</option>
                      <option>Female</option>
                      <option>Non-binary</option>
                      <option>Prefer not to say</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-[11px] font-medium text-[var(--hc-muted)] mb-1">
                Email address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@example.com"
                className="w-full min-h-[44px] rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-sm outline-none focus:border-[var(--hc-accent)]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--hc-muted)] mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder="Min. 6 characters"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 pr-11 text-sm outline-none focus:border-[var(--hc-accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-[var(--hc-muted)] hover:text-[var(--hc-text)] cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <div>
                <p className="text-xs font-medium text-[var(--hc-muted)] mb-2">
                  Pick your Hyderabad interests:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {INTERESTS.map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      onClick={() => toggleInterest(i.id)}
                      className={`min-h-[36px] px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                        interests.includes(i.id)
                          ? 'bg-[var(--hc-accent)] text-white border-[var(--hc-accent)]'
                          : 'bg-[var(--hc-surface-2)] text-[var(--hc-muted)] border-[var(--hc-border)] hover:border-[var(--hc-accent)]'
                      }`}
                    >
                      {i.emoji} {i.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {status && (
              <p
                className={`text-xs font-medium rounded-xl px-3 py-2 border ${
                  statusType === 'error'
                    ? 'bg-rose-500/10 text-rose-500 border-rose-500/25'
                    : 'bg-emerald-500/10 text-emerald-500 border-emerald-500/25'
                }`}
              >
                {status}
              </p>
            )}

            <button
              disabled={loading}
              type="submit"
              className="w-full min-h-[44px] bg-[var(--hc-accent)] hover:opacity-90 disabled:opacity-60 text-white font-semibold py-2.5 rounded-xl text-sm transition cursor-pointer"
            >
              {loading
                ? 'Please wait...'
                : mode === 'signup'
                  ? 'Create Account'
                  : 'Log In'}
            </button>
          </form>
        )}

        {/* Divider + External Social OAuth (Google, Facebook, Instagram) */}
        <div className="relative flex items-center justify-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-[var(--hc-border)]" />
          </div>
          <span className="relative px-3 bg-[var(--hc-surface)] text-[11px] font-semibold uppercase tracking-wider text-[var(--hc-muted)]">
            or continue with
          </span>
        </div>

        <SocialAuthButtons />
          </>
        )}
      </div>
    </main>
  );
}

export default function SignUpPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[var(--hc-bg)] text-[var(--hc-text)] flex items-center justify-center p-4 text-xs text-[var(--hc-muted)]">
          Loading sign-in options...
        </main>
      }
    >
      <SignUpView />
    </Suspense>
  );
}
