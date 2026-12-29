'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Phone,
} from 'lucide-react';
import BrandMark from '@/components/BrandMark';
import InstallLanding from '@/components/InstallLanding';
import ThemeToggle from '@/components/ThemeToggle';
import SocialAuthButtons from '@/components/auth/SocialAuthButtons';
import FirebasePhoneAuth from '@/components/auth/FirebasePhoneAuth';
import ProfileOnboarding from '@/components/auth/ProfileOnboarding';
import StartingCityPicker from '@/components/StartingCityPicker';
import AvatarPicker from '@/components/AvatarPicker';
import UserAvatar from '@/components/UserAvatar';
import { ANIME_AVATARS, DEFAULT_CITY, GENDER_OPTIONS, INTERESTS } from '@/lib/constants';
import {
  isProfileComplete,
  sanitizeInternalRedirect,
  sanitizeUsername,
  validateUsername,
} from '@/lib/auth-providers';
import { usePwaInstallGate } from '@/lib/pwa';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

function SignupContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pwaGate = usePwaInstallGate();

  const [modeOverride, setModeOverride] = useState<'login' | 'signup' | null>(
    null
  );
  const mode: 'login' | 'signup' =
    modeOverride ??
    (searchParams.get('mode') === 'login' ? 'login' : 'signup');

  const [authChannel, setAuthChannel] = useState<'email' | 'phone'>('email');
  const [forgotMode, setForgotMode] = useState(false);

  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionUser, setSessionUser] = useState<User | null>(null);
  const [existingProfile, setExistingProfile] =
    useState<Partial<Profile> | null>(null);

  // Email auth form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState('');
  const [startingCity, setStartingCity] = useState(DEFAULT_CITY);
  const [fullName, setFullName] = useState('');
  const [dob, setDob] = useState(''); // Empty default DOB
  const [gender, setGender] = useState<string>(GENDER_OPTIONS[0]);
  const [selectedAvatarUrl, setSelectedAvatarUrl] = useState<string | null>(
    ANIME_AVATARS[0].src
  );
  const [selectedAvatarIcon, setSelectedAvatarIcon] = useState<string>(
    ANIME_AVATARS[0].fallbackIcon
  );
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [dismissedQueryError, setDismissedQueryError] = useState(false);
  const [successNotice, setSuccessNotice] = useState('');

  const queryError = !dismissedQueryError
    ? searchParams.get('error') ?? ''
    : '';
  const visibleError = formError || queryError;

  const forceOnboarding = searchParams.get('onboarding') === '1';
  const providerHint = searchParams.get('provider');
  const igUsernameHint = searchParams.get('ig_username');
  const postAuthRedirect = sanitizeInternalRedirect(
    searchParams.get('next'),
    '/'
  );

  useEffect(() => {
    if (pwaGate !== 'app') return;

    let active = true;

    async function loadUserAndProfile(user: User | null) {
      if (!user) {
        if (active) {
          setSessionUser(null);
          setExistingProfile(null);
          setCheckingSession(false);
        }
        return;
      }

      const { data: profileRow } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (!active) return;
      setSessionUser(user);
      setExistingProfile((profileRow as Partial<Profile> | null) ?? null);
      setCheckingSession(false);
    }

    void supabase.auth.getSession().then(({ data: { session } }) => {
      void loadUserAndProfile(session?.user ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void loadUserAndProfile(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [pwaGate]);

  function clearFeedback() {
    setFormError('');
    setDismissedQueryError(true);
    setSuccessNotice('');
  }

  function switchMode(nextMode: 'login' | 'signup') {
    clearFeedback();
    setForgotMode(false);
    setModeOverride(nextMode);
  }

  function toggleInterest(id: string) {
    setSelectedInterests((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    clearFeedback();

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setFormError('Enter your account email to receive a reset link.');
      return;
    }

    setSubmitting(true);
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${window.location.origin}/auth/callback?type=recovery`,
    });
    setSubmitting(false);

    if (error) {
      setFormError(error.message);
      return;
    }

    setSuccessNotice(
      `If an account exists for ${cleanEmail}, we sent a password reset link. Check your inbox and spam folder.`
    );
  }

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    clearFeedback();

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setFormError('Enter both your email and password.');
      return;
    }

    setSubmitting(true);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    setSubmitting(false);

    if (error) {
      setFormError(error.message);
      return;
    }

    if (data.user) {
      const { data: profileRow } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .maybeSingle();

      if (isProfileComplete(profileRow as Partial<Profile> | null)) {
        router.replace(postAuthRedirect);
      } else {
        setSessionUser(data.user);
        setExistingProfile((profileRow as Partial<Profile> | null) ?? null);
      }
    }
  }

  async function handleEmailSignUp(e: React.FormEvent) {
    e.preventDefault();
    clearFeedback();

    const usernameCheck = validateUsername(username);
    if (!usernameCheck.ok) {
      setFormError(usernameCheck.error);
      return;
    }

    if (!fullName.trim()) {
      setFormError('Enter your full name (kept private).');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setFormError('Enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }

    if (!dob) {
      setFormError('Select your date of birth (kept private).');
      return;
    }

    if (selectedInterests.length < 1) {
      setFormError('Pick at least 1 interest.');
      return;
    }

    setSubmitting(true);
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: {
          username: usernameCheck.username,
          full_name: fullName.trim(),
          dob,
          gender,
          active_city: startingCity,
          joined_cities: [startingCity],
          interests: selectedInterests,
          avatar_url: selectedAvatarUrl,
          avatar_icon: selectedAvatarIcon,
          auth_provider: 'email',
        },
      },
    });

    if (error) {
      setSubmitting(false);
      setFormError(error.message);
      return;
    }

    // If session is immediately granted (email confirm off), save profile row now
    if (data.session?.user) {
      const { error: upsertErr } = await supabase.from('profiles').upsert(
        {
          id: data.session.user.id,
          username: usernameCheck.username,
          full_name: fullName.trim(),
          email: cleanEmail,
          dob,
          gender,
          auth_provider: 'email',
          avatar_url: selectedAvatarUrl,
          avatar_icon: selectedAvatarIcon,
          active_city: startingCity,
          joined_cities: [startingCity],
          interests: selectedInterests,
          profile_completed: true,
          presence: 'online',
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
      setSubmitting(false);

      if (upsertErr) {
        if (
          upsertErr.code === '23505' ||
          upsertErr.message.toLowerCase().includes('username')
        ) {
          setFormError(
            'Account created! That @username was just taken—pick another handle below to finish.'
          );
          setSessionUser(data.session.user);
          return;
        }
        setFormError(upsertErr.message);
        return;
      }

      router.replace(postAuthRedirect);
      return;
    }

    setSubmitting(false);
    setSuccessNotice(
      `Check your email (${cleanEmail}) and click the confirmation link to activate @${usernameCheck.username}.`
    );
  }

  if (pwaGate === 'loading') {
    return <div className="min-h-screen bg-[var(--bg)]" aria-hidden="true" />;
  }

  if (pwaGate === 'install') {
    return (
      <InstallLanding notice="Install CityCircle to your Home Screen to sign up or log in" />
    );
  }

  const needsOnboarding =
    Boolean(sessionUser) &&
    (forceOnboarding || !isProfileComplete(existingProfile));

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-md safe-pt safe-px">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="inline-flex items-center">
            <BrandMark size="sm" />
          </Link>
          <ThemeToggle showPalettes />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-4 py-8 sm:py-12">
        {checkingSession ? (
          <div className="flex flex-col items-center py-12 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-[var(--accent-text)]" />
            <p className="mt-3 text-sm text-[var(--text-muted)]">
              Checking your CityCircle session…
            </p>
          </div>
        ) : sessionUser && needsOnboarding ? (
          <ProfileOnboarding
            user={sessionUser}
            existingProfile={existingProfile}
            providerHint={providerHint}
            igUsernameHint={igUsernameHint}
            onComplete={() => router.replace(postAuthRedirect)}
            onSignedOut={() => {
              setSessionUser(null);
              setExistingProfile(null);
            }}
          />
        ) : sessionUser && isProfileComplete(existingProfile) ? (
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm">
            <div className="mx-auto flex justify-center">
              <UserAvatar
                avatarUrl={existingProfile?.avatar_url}
                avatarIcon={existingProfile?.avatar_icon}
                username={existingProfile?.username}
                size="xl"
              />
            </div>
            <h1 className="mt-3 text-xl font-bold">
              You&apos;re signed in as @{existingProfile?.username}
            </h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Your CityCircle profile is ready to go.
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <Link
                href={postAuthRedirect}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-contrast)] hover:opacity-95"
              >
                Open CityCircle
              </Link>
              <button
                type="button"
                onClick={async () => {
                  await supabase.auth.signOut();
                  setSessionUser(null);
                  setExistingProfile(null);
                }}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 text-sm font-semibold text-[var(--text)] cursor-pointer"
              >
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7 shadow-sm">
            {/* Header */}
            <div className="text-center">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                {mode === 'login'
                  ? 'Welcome back to CityCircle'
                  : 'Welcome to CityCircle'}
              </h1>
              <p className="mt-1 text-sm font-semibold">Your City. Your Circle.</p>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                {mode === 'login'
                  ? 'Sign in to catch up with your channels, stories, and friends.'
                  : 'Your real name, email, and phone stay private—only @username is public.'}
              </p>
            </div>

            {/* Persistent Mode Switcher: Log In / Sign Up */}
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="mt-5 grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`min-h-[40px] rounded-lg text-sm font-semibold transition cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => switchMode('signup')}
                className={`min-h-[40px] rounded-lg text-sm font-semibold transition cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Sign Up
              </button>
            </div>

            {/* Persistent Method Switcher: Email / Phone OTP (+91) */}
            <div
              role="tablist"
              aria-label="Sign-in method"
              className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authChannel === 'email'}
                onClick={() => {
                  clearFeedback();
                  setForgotMode(false);
                  setAuthChannel('email');
                }}
                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  authChannel === 'email'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Email</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authChannel === 'phone'}
                onClick={() => {
                  clearFeedback();
                  setForgotMode(false);
                  setAuthChannel('phone');
                }}
                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  authChannel === 'phone'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <Phone className="h-3.5 w-3.5" />
                <span>Phone OTP (+91)</span>
              </button>
            </div>

            {/* Alerts */}
            {visibleError && (
              <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-sm text-[var(--danger)]">
                {visibleError}
              </div>
            )}

            {successNotice && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3.5 py-3 text-sm text-[var(--success)]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{successNotice}</span>
              </div>
            )}

            {/* Main Method Body */}
            <div key={`${mode}:${authChannel}:${forgotMode}`} className="cc-tab mt-5">
              {authChannel === 'phone' ? (
                <FirebasePhoneAuth
                  onSwitchToEmail={() => {
                    clearFeedback();
                    setAuthChannel('email');
                  }}
                />
              ) : forgotMode ? (
                <form
                  onSubmit={(e) => void handleForgotPassword(e)}
                  className="space-y-4"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        clearFeedback();
                        setForgotMode(false);
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Back to Log In</span>
                    </button>
                    <h2 className="mt-1 text-base font-bold">
                      Reset your password
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      Enter your email address and we&apos;ll send you a secure
                      password reset link.
                    </p>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                      className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Sending reset link…</span>
                      </>
                    ) : (
                      <span>Send reset link</span>
                    )}
                  </button>
                </form>
              ) : mode === 'login' ? (
                <form
                  onSubmit={(e) => void handleEmailLogin(e)}
                  className="space-y-4"
                >
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Email Address
                    </label>
                    <input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                      className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          clearFeedback();
                          setForgotMode(true);
                        }}
                        className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        required
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 pr-11 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? 'Hide password' : 'Show password'
                        }
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Logging in…</span>
                      </>
                    ) : (
                      <span>Log In</span>
                    )}
                  </button>
                </form>
              ) : (
                <form
                  onSubmit={(e) => void handleEmailSignUp(e)}
                  className="space-y-4"
                >
                  <StartingCityPicker value={startingCity} onChange={setStartingCity} />
                  {/* Choose or Customize Male/Female Modern Anime Avatar */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Choose or Customize Your Avatar
                    </label>
                    <AvatarPicker
                      avatarUrl={selectedAvatarUrl}
                      avatarIcon={selectedAvatarIcon}
                      preferredGenderFilter={
                        gender === 'Female'
                          ? 'female'
                          : gender === 'Male'
                            ? 'male'
                            : 'all'
                      }
                      onChange={(nextUrl, nextIcon) => {
                        setSelectedAvatarUrl(nextUrl);
                        setSelectedAvatarIcon(nextIcon);
                      }}
                      onError={(msg) => setFormError(msg)}
                    />
                  </div>

                  {/* Public @username */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Public @username
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--text-muted)]">
                        @
                      </span>
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="hyd_builder"
                        required
                        maxLength={24}
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] pl-8 pr-3.5 text-sm font-medium text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                    {username.trim() && (
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        Public handle:{' '}
                        <strong className="text-[var(--accent-text)]">
                          @{sanitizeUsername(username)}
                        </strong>
                      </p>
                    )}
                  </div>

                  {/* Private Full Name */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        Full Name
                      </label>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                        <Lock className="h-3 w-3" />
                        Private
                      </span>
                    </div>
                    <input
                      type="text"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your real name"
                      required
                      className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  {/* Email & Password */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Email Address
                    </label>
                    <input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                      className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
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
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Private DOB & Gender */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        Date of Birth
                      </label>
                      <input
                        type="date"
                        value={dob}
                        onChange={(e) => setDob(e.target.value)}
                        required
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        Gender
                      </label>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      >
                        {GENDER_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* City Interests */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        City Interests (pick 1+)
                      </label>
                      <span className="text-xs font-semibold text-[var(--accent-text)]">
                        {selectedInterests.length} picked
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {INTERESTS.map((item) => {
                        const active = selectedInterests.includes(item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => toggleInterest(item.id)}
                            className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]/60'
                            }`}
                          >
                            <span>{item.emoji}</span>
                            <span>{item.label}</span>
                            {active && <Check className="h-3 w-3" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Creating your account…</span>
                      </>
                    ) : (
                      <span>Create CityCircle Account</span>
                    )}
                  </button>
                </form>
              )}

              {/* Social OAuth Buttons (hidden cleanly in production when disabled) */}
              <SocialAuthButtons onError={(msg) => setFormError(msg)} />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-[var(--text)]">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      }
    >
      <SignupContent />
    </Suspense>
  );
}
