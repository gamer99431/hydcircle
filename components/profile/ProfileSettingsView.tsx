'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  AtSign,
  Calendar,
  ChevronDown,
  ChevronRight,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Palette,
  Phone,
  Shield,
  ShieldBan,
} from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';
import UserAvatar from '@/components/UserAvatar';
import {
  MatureContentSettings,
  resolveMaturePreferencesFromProfile,
  toMatureProfileFields,
} from '@/features/circles-create-mature';
import { LiveThemePicker } from '@/features/live-themes';
import { setHydCirclePalette } from '@/components/ThemeHydrator';
import { validateUsername } from '@/lib/auth-providers';
import { DM_POLICY_OPTIONS, PALETTES, PRESENCE_OPTIONS } from '@/lib/constants';
import { isStaffRole } from '@/lib/rbac';
import { supabase } from '@/lib/supabase';
import type {
  DmPolicy,
  PresenceStatus,
  Profile,
  PublicProfile,
} from '@/lib/types';

type AccountRow = 'username' | 'email' | 'phone' | 'dob' | 'password';

interface ProfileSettingsViewProps {
  profile: Profile;
  isLocalPreview?: boolean;
  blockedIds?: string[];
  profilesById?: Record<string, PublicProfile>;
  onBack: () => void;
  onProfileUpdated: (next: Profile) => void;
  onPresenceChange: (next: PresenceStatus) => void;
  onUserUnblocked?: (userId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const INPUT_CLASS =
  'min-h-[44px] w-full rounded-xl border border-white/10 bg-black px-3.5 text-sm text-white placeholder:text-zinc-600 outline-none transition focus:border-white/35';

const SETTINGS_SCROLL_KEY = 'hydcircle:settings:scroll';

let pendingSettingsScrollY: number | null = null;
let settingsRestoreGeneration = 0;

function IconBadge({
  children,
  tone = 'default',
}: {
  children: ReactNode;
  tone?: 'default' | 'amber' | 'rose';
}) {
  const toneClass =
    tone === 'amber'
      ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
      : tone === 'rose'
        ? 'border-rose-500/30 bg-rose-500/10 text-rose-400'
        : 'border-white/10 bg-white/[0.05] text-zinc-200';

  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${toneClass}`}
    >
      {children}
    </span>
  );
}

function SegmentedControl<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
  disabled = false,
}: {
  ariaLabel: string;
  value: T;
  options: readonly { value: T; label: string; dotClass?: string }[];
  onChange: (next: T) => void;
  disabled?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-grid grid-flow-col rounded-xl border border-white/10 bg-black p-1"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${
              active
                ? 'bg-white text-black'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {option.dotClass && (
              <span
                className={`h-1.5 w-1.5 rounded-full ${option.dotClass}`}
              />
            )}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function formatDateOfBirth(value: string | null | undefined): string {
  if (!value) return 'Not set';
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function ProfileSettingsView({
  profile,
  isLocalPreview = false,
  blockedIds = [],
  profilesById = {},
  onBack,
  onProfileUpdated,
  onPresenceChange,
  onUserUnblocked,
  onNotify,
}: ProfileSettingsViewProps) {
  const router = useRouter();

  const [openRow, setOpenRow] = useState<AccountRow | null>(null);

  // Username
  const [usernameDraft, setUsernameDraft] = useState(profile.username);
  const [usernameError, setUsernameError] = useState('');
  const [savingUsername, setSavingUsername] = useState(false);

  // Email
  const [emailDraft, setEmailDraft] = useState('');
  const [emailError, setEmailError] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  // Phone
  const [phoneDraft, setPhoneDraft] = useState(profile.phone || '');
  const [phoneError, setPhoneError] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);

  // Date of birth
  const [dobDraft, setDobDraft] = useState(profile.dob || '');
  const [dobError, setDobError] = useState('');
  const [savingDob, setSavingDob] = useState(false);

  // Password
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Privacy / status toggles
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);

  // Blocked accounts
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [removedBlockedIds, setRemovedBlockedIds] = useState<string[]>([]);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedRaw = window.sessionStorage.getItem(SETTINGS_SCROLL_KEY);
      if (savedRaw) {
        window.sessionStorage.removeItem(SETTINGS_SCROLL_KEY);
        const parsed = Number(savedRaw);
        if (Number.isFinite(parsed) && parsed > 0) {
          pendingSettingsScrollY = parsed;
        }
      }
    } catch {
      // Storage can be unavailable in hardened browser contexts.
    }
    const initialTarget = pendingSettingsScrollY;
    if (initialTarget === null || initialTarget <= 0) return;
    const targetY: number = initialTarget;

    const generation = ++settingsRestoreGeneration;
    let frame = 0;
    let cancelled = false;
    const startedAt = performance.now();

    function clearPendingTarget() {
      if (pendingSettingsScrollY === targetY) {
        pendingSettingsScrollY = null;
      }
    }

    function cancelRestore() {
      if (cancelled) return;
      cancelled = true;
      if (frame) window.cancelAnimationFrame(frame);
      clearPendingTarget();
    }

    function handleUserKey(event: KeyboardEvent) {
      if (
        event.key === 'ArrowUp' ||
        event.key === 'ArrowDown' ||
        event.key === 'PageUp' ||
        event.key === 'PageDown' ||
        event.key === 'Home' ||
        event.key === 'End' ||
        event.key === ' '
      ) {
        cancelRestore();
      }
    }

    function tick() {
      if (cancelled) return;
      const currentY = window.scrollY || window.pageYOffset || 0;
      if (Math.abs(currentY - targetY) > 1) {
        window.scrollTo(0, targetY);
      }
      // Next.js can reset scroll after the route transition commits, so keep
      // restoring for a short window while allowing immediate user override.
      if (performance.now() - startedAt < 600) {
        frame = window.requestAnimationFrame(tick);
      } else {
        clearPendingTarget();
      }
    }

    window.addEventListener('wheel', cancelRestore, { passive: true });
    window.addEventListener('touchstart', cancelRestore, { passive: true });
    window.addEventListener('pointerdown', cancelRestore, { passive: true });
    window.addEventListener('keydown', handleUserKey);
    frame = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener('wheel', cancelRestore);
      window.removeEventListener('touchstart', cancelRestore);
      window.removeEventListener('pointerdown', cancelRestore);
      window.removeEventListener('keydown', handleUserKey);
      const cleanupGeneration = generation;
      window.setTimeout(() => {
        if (settingsRestoreGeneration === cleanupGeneration) {
          clearPendingTarget();
        }
      }, 0);
    };
  }, []);

  function handleOpenAdmin(event: React.MouseEvent<HTMLAnchorElement>) {
    const scrollY =
      typeof window === 'undefined'
        ? 0
        : window.scrollY || window.pageYOffset || 0;
    try {
      window.sessionStorage.setItem(SETTINGS_SCROLL_KEY, String(scrollY));
    } catch {
      // Storage can be unavailable in hardened browser contexts.
    }
    setOpenRow(null);
    setBlockedOpen(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'profile');
      url.searchParams.set('settings', '1');
      if (isLocalPreview) url.searchParams.set('preview_shell', '1');
      window.history.replaceState(
        window.history.state,
        '',
        `${url.pathname}?${url.searchParams.toString()}`
      );
    }
    if (event.defaultPrevented) return;
  }

  const displayEmail = profile.email || 'Not set';
  const visibleBlockedIds = blockedIds.filter(
    (id) => !removedBlockedIds.includes(id)
  );
  const dmPolicyDescription =
    DM_POLICY_OPTIONS.find((option) => option.id === profile.dm_policy)
      ?.description || '';

  function toggleAccountRow(row: AccountRow) {
    const next = openRow === row ? null : row;
    setOpenRow(next);

    if (next === 'username') {
      setUsernameDraft(profile.username);
      setUsernameError('');
    } else if (next === 'email') {
      setEmailDraft(
        profile.email && !profile.email.endsWith('.hydcircle.local')
          ? profile.email
          : ''
      );
      setEmailError('');
    } else if (next === 'phone') {
      setPhoneDraft(profile.phone || '');
      setPhoneError('');
    } else if (next === 'dob') {
      setDobDraft(profile.dob || '');
      setDobError('');
    } else if (next === 'password') {
      setNewPassword('');
      setConfirmPassword('');
      setPasswordError('');
    }
  }

  async function handleSaveUsername(e: React.FormEvent) {
    e.preventDefault();
    setUsernameError('');

    const check = validateUsername(usernameDraft);
    if (!check.ok) {
      setUsernameError(check.error);
      return;
    }

    const candidate = check.username;
    if (candidate === profile.username) {
      setOpenRow(null);
      return;
    }

    if (isLocalPreview) {
      const taken = Object.values(profilesById).some(
        (item) =>
          item.id !== profile.id &&
          item.username.toLowerCase() === candidate
      );
      if (taken) {
        setUsernameError(
          'That @username is already taken. Try another handle.'
        );
        return;
      }
      onProfileUpdated({
        ...profile,
        username: candidate,
        updated_at: new Date().toISOString(),
      });
      onNotify(`Username updated to @${candidate}.`, 'success');
      setOpenRow(null);
      return;
    }

    setSavingUsername(true);
    const { data: existing, error: lookupError } = await supabase
      .from('public_profiles')
      .select('id')
      .eq('username', candidate)
      .neq('id', profile.id)
      .maybeSingle();

    if (lookupError) {
      setSavingUsername(false);
      setUsernameError('Could not check username availability. Try again.');
      return;
    }

    if (existing) {
      setSavingUsername(false);
      setUsernameError('That @username is already taken. Try another handle.');
      return;
    }

    const { data, error } = await supabase
      .from('profiles')
      .update({ username: candidate })
      .eq('id', profile.id)
      .select('*')
      .single();
    setSavingUsername(false);

    if (error || !data) {
      const message =
        error?.code === '23505' ||
        error?.message?.toLowerCase().includes('username')
          ? 'That @username is already taken. Try another handle.'
          : error?.message || 'Could not update username.';
      setUsernameError(message);
      return;
    }

    onProfileUpdated(data as Profile);
    onNotify(`Username updated to @${candidate}.`, 'success');
    setOpenRow(null);
  }

  async function handleSaveEmail(e: React.FormEvent) {
    e.preventDefault();
    setEmailError('');

    const clean = emailDraft.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setEmailError('Enter a valid email address.');
      return;
    }

    if (isLocalPreview) {
      onProfileUpdated({ ...profile, email: clean });
      onNotify(`Confirmation link sent to ${clean}.`, 'success');
      setOpenRow(null);
      return;
    }

    setSavingEmail(true);
    const { error } = await supabase.auth.updateUser({ email: clean });
    if (error) {
      setSavingEmail(false);
      setEmailError(error.message);
      return;
    }

    const { data: updatedProfile } = await supabase
      .from('profiles')
      .update({ email: clean })
      .eq('id', profile.id)
      .select('*')
      .single();
    setSavingEmail(false);

    if (updatedProfile) {
      onProfileUpdated(updatedProfile as Profile);
    } else {
      onProfileUpdated({ ...profile, email: clean });
    }
    onNotify(
      `Confirmation link sent to ${clean}. Check your inbox to verify.`,
      'success'
    );
    setOpenRow(null);
  }

  async function handleSavePhone(e: React.FormEvent) {
    e.preventDefault();
    setPhoneError('');

    const clean = phoneDraft.trim();
    if (clean && !/^\+?[0-9\s()-]{7,18}$/.test(clean)) {
      setPhoneError('Enter a valid mobile number.');
      return;
    }

    const nextPhone = clean || null;
    const successMessage = nextPhone
      ? 'Mobile number updated.'
      : 'Mobile number removed.';

    if (isLocalPreview) {
      onProfileUpdated({ ...profile, phone: nextPhone });
      onNotify(successMessage, 'success');
      setOpenRow(null);
      return;
    }

    setSavingPhone(true);
    const { data, error } = await supabase
      .from('profiles')
      .update({ phone: nextPhone })
      .eq('id', profile.id)
      .select('*')
      .single();
    setSavingPhone(false);

    if (error || !data) {
      setPhoneError(error?.message || 'Could not update mobile number.');
      return;
    }

    onProfileUpdated(data as Profile);
    onNotify(successMessage, 'success');
    setOpenRow(null);
  }

  async function handleSaveDob(e: React.FormEvent) {
    e.preventDefault();
    setDobError('');

    const nextDob = dobDraft || null;
    if (nextDob) {
      const parsed = new Date(`${nextDob}T00:00:00`);
      if (Number.isNaN(parsed.getTime())) {
        setDobError('Select a valid date.');
        return;
      }
      if (parsed.getTime() > Date.now()) {
        setDobError('Date of birth cannot be in the future.');
        return;
      }
    }

    const successMessage = nextDob
      ? 'Date of birth updated.'
      : 'Date of birth removed.';

    if (isLocalPreview) {
      onProfileUpdated({ ...profile, dob: nextDob });
      onNotify(successMessage, 'success');
      setOpenRow(null);
      return;
    }

    setSavingDob(true);
    const { data, error } = await supabase
      .from('profiles')
      .update({ dob: nextDob })
      .eq('id', profile.id)
      .select('*')
      .single();
    setSavingDob(false);

    if (error || !data) {
      setDobError(error?.message || 'Could not update date of birth.');
      return;
    }

    onProfileUpdated(data as Profile);
    onNotify(successMessage, 'success');
    setOpenRow(null);
  }

  async function handleSavePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError('');

    if (newPassword.length < 6) {
      setPasswordError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }

    if (isLocalPreview) {
      setNewPassword('');
      setConfirmPassword('');
      onNotify('Password updated.', 'success');
      setOpenRow(null);
      return;
    }

    setSavingPassword(true);
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    setSavingPassword(false);

    if (error) {
      setPasswordError(error.message);
      return;
    }

    setNewPassword('');
    setConfirmPassword('');
    onNotify('Password updated.', 'success');
    setOpenRow(null);
  }

  async function persistProfilePatch(
    patch: Partial<
      Pick<
        Profile,
        | 'is_private'
        | 'dm_policy'
        | 'manual_offline'
        | 'presence_state'
        | 'presence'
        | 'last_seen_at'
      >
    >,
    successMessage: string,
    key: string
  ) {
    if (isLocalPreview) {
      onProfileUpdated({
        ...profile,
        ...patch,
        updated_at: new Date().toISOString(),
      });
      onNotify(successMessage, 'success');
      return;
    }

    setUpdatingKey(key);
    const { data, error } = await supabase
      .from('profiles')
      .update(patch)
      .eq('id', profile.id)
      .select('*')
      .single();
    setUpdatingKey(null);

    if (error || !data) {
      onNotify(error?.message || 'Could not update setting.', 'error');
      return;
    }

    onProfileUpdated(data as Profile);
    onNotify(successMessage, 'success');
  }

  async function handleUnblock(userId: string, handle: string) {
    setUnblockingId(userId);

    if (!isLocalPreview) {
      const { error } = await supabase
        .from('blocks')
        .delete()
        .eq('blocker_id', profile.id)
        .eq('blocked_id', userId);
      if (error) {
        setUnblockingId(null);
        onNotify(error.message, 'error');
        return;
      }
    }

    setUnblockingId(null);
    setRemovedBlockedIds((prev) =>
      prev.includes(userId) ? prev : [...prev, userId]
    );
    onUserUnblocked?.(userId);
    onNotify(`Unblocked @${handle}.`, 'info');
  }

  async function handleLogOut() {
    await supabase.auth.signOut();
    router.replace('/signup?mode=login');
  }

  const accountRowButtonClass =
    'flex min-h-[62px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-white/[0.03] cursor-pointer';

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="-ml-1 inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-2 text-sm font-bold text-white transition hover:bg-white/[0.06] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Settings</span>
        </button>
      </header>

      {/* ACCOUNT */}
      <section className="space-y-2">
        <h2 className="px-1 text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">
          Account
        </h2>
        <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-[#060606]/82 backdrop-blur-md">
          {/* Username */}
          <div>
            <button
              type="button"
              aria-expanded={openRow === 'username'}
              onClick={() => toggleAccountRow('username')}
              className={accountRowButtonClass}
            >
              <span className="flex min-w-0 items-center gap-3">
                <IconBadge>
                  <AtSign className="h-4 w-4" />
                </IconBadge>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-white">
                    Username
                  </span>
                  <span className="block truncate text-xs text-zinc-500">
                    @{profile.username}
                  </span>
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${
                  openRow === 'username' ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openRow === 'username' && (
              <form
                onSubmit={(e) => void handleSaveUsername(e)}
                className="space-y-2.5 px-4 pb-4"
              >
                <label
                  htmlFor="settings-username-input"
                  className="block text-[11px] font-semibold text-zinc-500"
                >
                  New Username
                </label>
                <div className="flex items-center rounded-xl border border-white/10 bg-black transition focus-within:border-white/35">
                  <span className="pl-3 text-sm text-zinc-500">@</span>
                  <input
                    id="settings-username-input"
                    type="text"
                    autoComplete="username"
                    maxLength={24}
                    value={usernameDraft}
                    onChange={(e) => {
                      setUsernameDraft(e.target.value);
                      if (usernameError) setUsernameError('');
                    }}
                    placeholder="username"
                    className="min-h-[44px] w-full bg-transparent px-1.5 text-sm text-white outline-none placeholder:text-zinc-600"
                  />
                </div>
                {usernameError && (
                  <p className="text-xs font-medium text-rose-400">
                    {usernameError}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOpenRow(null)}
                    className="min-h-[38px] rounded-xl border border-white/10 bg-black px-3.5 text-xs font-semibold text-zinc-400 transition hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingUsername}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-extrabold text-black transition hover:bg-zinc-200 disabled:opacity-60 cursor-pointer"
                  >
                    {savingUsername && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>{savingUsername ? 'Checking…' : 'Save Username'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Email */}
          <div>
            <button
              type="button"
              aria-expanded={openRow === 'email'}
              onClick={() => toggleAccountRow('email')}
              className={accountRowButtonClass}
            >
              <span className="flex min-w-0 items-center gap-3">
                <IconBadge>
                  <Mail className="h-4 w-4" />
                </IconBadge>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-white">
                    Email
                  </span>
                  <span className="block truncate text-xs text-zinc-500">
                    {displayEmail}
                  </span>
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${
                  openRow === 'email' ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openRow === 'email' && (
              <form
                onSubmit={(e) => void handleSaveEmail(e)}
                className="space-y-2.5 px-4 pb-4"
              >
                <label
                  htmlFor="settings-email-input"
                  className="block text-[11px] font-semibold text-zinc-500"
                >
                  New Email Address
                </label>
                <input
                  id="settings-email-input"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={emailDraft}
                  onChange={(e) => {
                    setEmailDraft(e.target.value);
                    if (emailError) setEmailError('');
                  }}
                  placeholder="you@example.com"
                  className={INPUT_CLASS}
                />
                {emailError && (
                  <p className="text-xs font-medium text-rose-400">
                    {emailError}
                  </p>
                )}
                <p className="text-[11px] leading-relaxed text-zinc-600">
                  We&apos;ll send a confirmation link to verify the new email.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOpenRow(null)}
                    className="min-h-[38px] rounded-xl border border-white/10 bg-black px-3.5 text-xs font-semibold text-zinc-400 transition hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEmail}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-extrabold text-black transition hover:bg-zinc-200 disabled:opacity-60 cursor-pointer"
                  >
                    {savingEmail && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>{savingEmail ? 'Sending…' : 'Update Email'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Mobile Number */}
          <div>
            <button
              type="button"
              aria-expanded={openRow === 'phone'}
              onClick={() => toggleAccountRow('phone')}
              className={accountRowButtonClass}
            >
              <span className="flex min-w-0 items-center gap-3">
                <IconBadge>
                  <Phone className="h-4 w-4" />
                </IconBadge>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-white">
                    Mobile Number
                  </span>
                  <span className="block truncate text-xs text-zinc-500">
                    {profile.phone || 'Not set'}
                  </span>
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${
                  openRow === 'phone' ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openRow === 'phone' && (
              <form
                onSubmit={(e) => void handleSavePhone(e)}
                className="space-y-2.5 px-4 pb-4"
              >
                <label
                  htmlFor="settings-phone-input"
                  className="block text-[11px] font-semibold text-zinc-500"
                >
                  Mobile Number
                </label>
                <input
                  id="settings-phone-input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phoneDraft}
                  onChange={(e) => {
                    setPhoneDraft(e.target.value);
                    if (phoneError) setPhoneError('');
                  }}
                  placeholder="+91 98765 43210"
                  className={INPUT_CLASS}
                />
                {phoneError && (
                  <p className="text-xs font-medium text-rose-400">
                    {phoneError}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOpenRow(null)}
                    className="min-h-[38px] rounded-xl border border-white/10 bg-black px-3.5 text-xs font-semibold text-zinc-400 transition hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPhone}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-extrabold text-black transition hover:bg-zinc-200 disabled:opacity-60 cursor-pointer"
                  >
                    {savingPhone && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>{savingPhone ? 'Saving…' : 'Save Number'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Date of Birth */}
          <div>
            <button
              type="button"
              aria-expanded={openRow === 'dob'}
              onClick={() => toggleAccountRow('dob')}
              className={accountRowButtonClass}
            >
              <span className="flex min-w-0 items-center gap-3">
                <IconBadge>
                  <Calendar className="h-4 w-4" />
                </IconBadge>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-white">
                    Date of Birth
                  </span>
                  <span className="block truncate text-xs text-zinc-500">
                    {formatDateOfBirth(profile.dob)}
                  </span>
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${
                  openRow === 'dob' ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openRow === 'dob' && (
              <form
                onSubmit={(e) => void handleSaveDob(e)}
                className="space-y-2.5 px-4 pb-4"
              >
                <label
                  htmlFor="settings-dob-input"
                  className="block text-[11px] font-semibold text-zinc-500"
                >
                  Date of Birth
                </label>
                <input
                  id="settings-dob-input"
                  type="date"
                  value={dobDraft}
                  onChange={(e) => {
                    setDobDraft(e.target.value);
                    if (dobError) setDobError('');
                  }}
                  className={INPUT_CLASS}
                />
                {dobError && (
                  <p className="text-xs font-medium text-rose-400">
                    {dobError}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOpenRow(null)}
                    className="min-h-[38px] rounded-xl border border-white/10 bg-black px-3.5 text-xs font-semibold text-zinc-400 transition hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingDob}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-extrabold text-black transition hover:bg-zinc-200 disabled:opacity-60 cursor-pointer"
                  >
                    {savingDob && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>{savingDob ? 'Saving…' : 'Save Date'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Password */}
          <div>
            <button
              type="button"
              aria-expanded={openRow === 'password'}
              onClick={() => toggleAccountRow('password')}
              className={accountRowButtonClass}
            >
              <span className="flex min-w-0 items-center gap-3">
                <IconBadge>
                  <KeyRound className="h-4 w-4" />
                </IconBadge>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-white">
                    Password
                  </span>
                  <span className="block truncate text-xs text-zinc-500">
                    Update your password
                  </span>
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${
                  openRow === 'password' ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openRow === 'password' && (
              <form
                onSubmit={(e) => void handleSavePassword(e)}
                className="space-y-3 px-4 pb-4"
              >
                <div>
                  <label
                    htmlFor="settings-new-password"
                    className="mb-1.5 block text-[11px] font-semibold text-zinc-500"
                  >
                    New Password
                  </label>
                  <input
                    id="settings-new-password"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (passwordError) setPasswordError('');
                    }}
                    placeholder="At least 6 characters"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label
                    htmlFor="settings-confirm-password"
                    className="mb-1.5 block text-[11px] font-semibold text-zinc-500"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="settings-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (passwordError) setPasswordError('');
                    }}
                    placeholder="Re-enter new password"
                    className={INPUT_CLASS}
                  />
                </div>
                {passwordError && (
                  <p className="text-xs font-medium text-rose-400">
                    {passwordError}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOpenRow(null)}
                    className="min-h-[38px] rounded-xl border border-white/10 bg-black px-3.5 text-xs font-semibold text-zinc-400 transition hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-extrabold text-black transition hover:bg-zinc-200 disabled:opacity-60 cursor-pointer"
                  >
                    {savingPassword && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>
                      {savingPassword ? 'Updating…' : 'Update Password'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* PRIVACY & STATUS */}
      <section className="space-y-2">
        <h2 className="px-1 text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">
          Privacy &amp; Status
        </h2>
        <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-[#060606]/82 backdrop-blur-md">
          {/* Account Privacy */}
          <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <IconBadge>
                <Lock className="h-4 w-4" />
              </IconBadge>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white">Account Privacy</p>
                <p className="text-xs text-zinc-500">
                  {profile.is_private
                    ? 'New followers must be approved before seeing your posts & stories.'
                    : 'Anyone on CityCircle can follow you and see your public posts.'}
                </p>
              </div>
            </div>
            <SegmentedControl
              ariaLabel="Account privacy"
              value={profile.is_private ? 'private' : 'public'}
              disabled={updatingKey === 'privacy'}
              onChange={(next) =>
                void persistProfilePatch(
                  { is_private: next === 'private' },
                  next === 'private'
                    ? 'Account is now private.'
                    : 'Account is now public.',
                  'privacy'
                )
              }
              options={[
                { value: 'public', label: 'Public' },
                { value: 'private', label: 'Private' },
              ]}
            />
          </div>

          {/* Direct Messages */}
          <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <IconBadge>
                <MessageCircle className="h-4 w-4" />
              </IconBadge>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white">Direct Messages</p>
                <p className="text-xs leading-relaxed text-zinc-500">
                  {dmPolicyDescription}
                </p>
              </div>
            </div>
            <SegmentedControl<DmPolicy>
              ariaLabel="Direct message policy"
              value={profile.dm_policy}
              disabled={updatingKey === 'dm'}
              onChange={(next) =>
                void persistProfilePatch(
                  { dm_policy: next },
                  next === 'request'
                    ? 'Direct messages set to Requests.'
                    : 'Direct messages set to Everyone.',
                  'dm'
                )
              }
              options={[
                { value: 'request', label: 'Requests' },
                { value: 'everyone', label: 'Everyone' },
              ]}
            />
          </div>

          {/* Appear Offline Lock */}
          <div
            data-testid="settings-appear-offline-row"
            className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-center gap-3">
              <IconBadge>
                <Activity className="h-4 w-4" />
              </IconBadge>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white">Appear Offline</p>
                <p className="text-xs text-zinc-500">
                  {profile.manual_offline
                    ? 'You appear Offline across all devices until switched back to Online (Auto).'
                    : 'Automatically shows Online while active, Away after closing, and Offline after 5 minutes.'}
                </p>
              </div>
            </div>
            <div data-testid="settings-appear-offline-toggle">
              <SegmentedControl<'auto' | 'offline'>
                ariaLabel="Appear offline setting"
                value={profile.manual_offline ? 'offline' : 'auto'}
                disabled={updatingKey === 'manual_offline'}
                onChange={(next) => {
                  const nextOffline = next === 'offline';
                  const nowIso = new Date().toISOString();
                  const nextState: PresenceStatus = nextOffline
                    ? 'offline'
                    : 'online';
                  void persistProfilePatch(
                    {
                      manual_offline: nextOffline,
                      presence_state: nextState,
                      presence: nextState,
                      last_seen_at: nowIso,
                    },
                    nextOffline
                      ? 'Appear Offline enabled across all sessions.'
                      : 'Automatic Online presence restored.',
                    'manual_offline'
                  );
                }}
                options={[
                  {
                    value: 'auto',
                    label: 'Online (Auto)',
                    dotClass: 'bg-[#22C55E]',
                  },
                  {
                    value: 'offline',
                    label: 'Offline',
                    dotClass: 'bg-zinc-500',
                  },
                ]}
              />
            </div>
          </div>

          {/* Online Status */}
          <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <IconBadge>
                <Activity className="h-4 w-4" />
              </IconBadge>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white">Status Override</p>
                <p className="text-xs text-zinc-500">
                  {profile.manual_offline
                    ? 'Locked to Offline while Appear Offline is active.'
                    : "Show whether you're Online, Away, or Offline."}
                </p>
              </div>
            </div>
            <SegmentedControl<PresenceStatus>
              ariaLabel="Online status"
              value={profile.manual_offline ? 'offline' : profile.presence}
              disabled={Boolean(profile.manual_offline)}
              onChange={(next) => onPresenceChange(next)}
              options={PRESENCE_OPTIONS.map((option) => ({
                value: option.id,
                label: option.label,
                dotClass: option.dotClass,
              }))}
            />
          </div>

          {/* Blocked Accounts */}
          <div>
            <button
              type="button"
              aria-expanded={blockedOpen}
              onClick={() => setBlockedOpen((prev) => !prev)}
              className={accountRowButtonClass}
            >
              <span className="flex min-w-0 items-center gap-3">
                <IconBadge>
                  <ShieldBan className="h-4 w-4" />
                </IconBadge>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-white">
                    Blocked Accounts
                  </span>
                  <span className="block truncate text-xs text-zinc-500">
                    {visibleBlockedIds.length === 0
                      ? 'No blocked accounts'
                      : `${visibleBlockedIds.length} blocked`}
                  </span>
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${
                  blockedOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {blockedOpen && (
              <div className="space-y-2 border-t border-white/10 px-4 py-3">
                {visibleBlockedIds.length === 0 ? (
                  <p className="py-2 text-center text-xs text-zinc-500">
                    You haven&apos;t blocked anyone.
                  </p>
                ) : (
                  visibleBlockedIds.map((uid) => {
                    const blockedProfile = profilesById[uid];
                    const handle = blockedProfile?.username || 'member';
                    return (
                      <div
                        key={uid}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black p-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <UserAvatar
                            avatarUrl={blockedProfile?.avatar_url}
                            avatarIcon={blockedProfile?.avatar_icon}
                            username={handle}
                            size="sm"
                          />
                          <span className="truncate text-xs font-bold text-white">
                            @{handle}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={unblockingId === uid}
                          onClick={() => void handleUnblock(uid, handle)}
                          className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-xs font-bold text-white transition hover:border-white/30 hover:bg-white/[0.08] disabled:opacity-60 cursor-pointer"
                        >
                          {unblockingId === uid && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          <span>Unblock</span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* MATURE CONTENT (18+) */}
      <section className="space-y-2">
        <h2 className="px-1 text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">
          Content Controls
        </h2>
        <div className="rounded-2xl border border-white/10 bg-[#060606]/82 backdrop-blur-md p-4">
          <MatureContentSettings
            preferences={resolveMaturePreferencesFromProfile(profile)}
            userId={profile.id}
            isLocalPreview={isLocalPreview}
            onChange={(nextPrefs) => {
              onProfileUpdated({
                ...profile,
                ...toMatureProfileFields(nextPrefs),
              });
            }}
          />
        </div>
      </section>

      {/* APPEARANCE */}
      <section className="space-y-2">
        <h2 className="px-1 text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">
          Appearance
        </h2>
        <div className="space-y-4 rounded-2xl border border-white/10 bg-[#060606]/82 backdrop-blur-md p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <IconBadge>
                <Palette className="h-4 w-4" />
              </IconBadge>
              <div>
                <p className="text-sm font-bold text-white">Theme</p>
                <p className="text-xs text-zinc-500">Light or dark mode</p>
              </div>
            </div>
            <ThemeToggle compact />
          </div>

          <div className="border-t border-white/10 pt-3">
            <p className="mb-2 text-[11px] font-semibold text-zinc-500">
              Accent palette
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {PALETTES.map((palette) => (
                <button
                  key={palette.id}
                  type="button"
                  title={palette.name}
                  aria-label={`Use ${palette.name} palette`}
                  onClick={() => setHydCirclePalette(palette.id)}
                  className="h-6 w-6 rounded-full border border-white/20 transition hover:scale-110 cursor-pointer"
                  style={{
                    background:
                      palette.id === 'mono'
                        ? 'linear-gradient(135deg, #000000 50%, #ffffff 50%)'
                        : palette.darkSwatch,
                  }}
                />
              ))}
            </div>
          </div>

          <div className="border-t border-white/10 pt-4">
            <LiveThemePicker />
          </div>
        </div>
      </section>

      {/* SESSION / STAFF */}
      <section className="space-y-2">
        <h2 className="px-1 text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">
          Session / Staff
        </h2>
        <div className="space-y-3">
          {isStaffRole(profile.role) && (
            <Link
              href={
                isLocalPreview
                  ? '/admin?preview_shell=1&from=settings'
                  : '/admin?from=settings'
              }
              onClick={handleOpenAdmin}
              data-testid="settings-open-admin-link"
              className="flex min-h-[58px] w-full items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-3 text-left transition hover:border-white/35 hover:bg-white/[0.07]"
            >
              <span className="flex min-w-0 items-center gap-3">
                <IconBadge>
                  <Shield className="h-4 w-4" />
                </IconBadge>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-white">
                    Open CityCircle Admin
                  </span>
                  <span className="block truncate text-xs text-zinc-500">
                    Moderation, staff &amp; community tools
                  </span>
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />
            </Link>
          )}

          <button
            type="button"
            onClick={() => void handleLogOut()}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/45 bg-transparent px-4 text-sm font-bold text-rose-400 transition hover:border-rose-500/70 hover:bg-rose-500/10 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Log Out</span>
          </button>
        </div>
      </section>
    </div>
  );
}
