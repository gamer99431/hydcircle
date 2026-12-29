'use client';

import { useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Check,
  Loader2,
  Lock,
  LogOut,
  Sparkles,
} from 'lucide-react';
import StartingCityPicker from '@/components/StartingCityPicker';
import AvatarPicker from '@/components/AvatarPicker';
import { ANIME_AVATARS, DEFAULT_CITY, GENDER_OPTIONS, INTERESTS } from '@/lib/constants';
import { sanitizeUsername, validateUsername } from '@/lib/auth-providers';
import { supabase } from '@/lib/supabase';
import type { AuthProvider, Profile } from '@/lib/types';

interface ProfileOnboardingProps {
  user: User;
  existingProfile?: Partial<Profile> | null;
  providerHint?: string | null;
  igUsernameHint?: string | null;
  onComplete: () => void;
  onSignedOut: () => void;
}

function resolveAuthProvider(
  user: User,
  existing?: Partial<Profile> | null,
  hint?: string | null
): AuthProvider {
  const candidate =
    existing?.auth_provider ||
    hint ||
    (user.user_metadata?.auth_provider as string | undefined) ||
    (user.app_metadata?.provider as string | undefined) ||
    'email';

  if (
    candidate === 'phone' ||
    candidate === 'google' ||
    candidate === 'facebook' ||
    candidate === 'instagram'
  ) {
    return candidate;
  }
  return 'email';
}

export default function ProfileOnboarding({
  user,
  existingProfile,
  providerHint,
  igUsernameHint,
  onComplete,
  onSignedOut,
}: ProfileOnboardingProps) {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const initialIg =
    existingProfile?.socials?.instagram ||
    igUsernameHint ||
    (typeof meta.instagram_username === 'string'
      ? meta.instagram_username
      : '');

  const suggestedHandle = sanitizeUsername(
    existingProfile?.username ||
      (typeof meta.username === 'string' ? meta.username : '') ||
      initialIg ||
      (typeof meta.full_name === 'string' ? meta.full_name : '') ||
      (user.email && !user.email.endsWith('.hydcircle.local')
        ? user.email.split('@')[0]
        : '')
  );

  const [username, setUsername] = useState(suggestedHandle);
  const [startingCity, setStartingCity] = useState(existingProfile?.active_city ||
    (typeof meta.active_city === 'string' ? meta.active_city : DEFAULT_CITY));
  const [fullName, setFullName] = useState(
    existingProfile?.full_name ||
      (typeof meta.full_name === 'string' ? meta.full_name : '') ||
      (typeof meta.name === 'string' ? meta.name : '')
  );
  const [dob, setDob] = useState(
    existingProfile?.dob || (typeof meta.dob === 'string' ? meta.dob : '')
  );
  const [gender, setGender] = useState<string>(
    existingProfile?.gender ||
      (typeof meta.gender === 'string' ? meta.gender : GENDER_OPTIONS[0])
  );
  const [bio, setBio] = useState(existingProfile?.bio || '');
  const [avatarIcon, setAvatarIcon] = useState(
    existingProfile?.avatar_icon ||
      (typeof meta.avatar_icon === 'string'
        ? meta.avatar_icon
        : ANIME_AVATARS[0].fallbackIcon)
  );
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    existingProfile?.avatar_url ||
      (typeof meta.avatar_url === 'string'
        ? meta.avatar_url
        : ANIME_AVATARS[0].src)
  );
  const [selectedInterests, setSelectedInterests] = useState<string[]>(
    Array.isArray(existingProfile?.interests) &&
      existingProfile.interests.length > 0
      ? existingProfile.interests
      : Array.isArray(meta.interests)
        ? (meta.interests as string[])
        : []
  );

  const [instagram, setInstagram] = useState(initialIg);
  const [linkedin, setLinkedin] = useState(
    existingProfile?.socials?.linkedin || ''
  );
  const [reddit, setReddit] = useState(existingProfile?.socials?.reddit || '');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const cleanedPreview = sanitizeUsername(username);

  function toggleInterest(id: string) {
    setSelectedInterests((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    onSignedOut();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    const usernameCheck = validateUsername(username);
    if (!usernameCheck.ok) {
      setError(usernameCheck.error);
      return;
    }

    if (!fullName.trim()) {
      setError('Please enter your full name (kept strictly private).');
      return;
    }

    if (!dob) {
      setError('Please select your date of birth (kept strictly private).');
      return;
    }

    if (selectedInterests.length < 1) {
      setError('Pick at least 1 interest to personalize your feed.');
      return;
    }

    setSaving(true);
    const authProvider = resolveAuthProvider(
      user,
      existingProfile,
      providerHint
    );
    const verifiedPhone =
      existingProfile?.phone ||
      user.phone ||
      (typeof meta.phone === 'string' ? meta.phone : null);
    const instagramId =
      existingProfile?.instagram_id ||
      (typeof meta.instagram_id === 'string' ? meta.instagram_id : null);
    const realEmail =
      user.email && !user.email.endsWith('.hydcircle.local')
        ? user.email
        : existingProfile?.email || null;

    const { error: upsertErr } = await supabase.from('profiles').upsert(
      {
        id: user.id,
        username: usernameCheck.username,
        full_name: fullName.trim(),
        email: realEmail,
        dob,
        gender,
        phone: verifiedPhone,
        instagram_id: instagramId,
        auth_provider: authProvider,
        avatar_url: avatarUrl,
        avatar_icon: avatarIcon,
        bio: bio.trim(),
        interests: selectedInterests,
        socials: {
          instagram: instagram.trim().replace(/^@+/, ''),
          linkedin: linkedin.trim(),
          reddit: reddit.trim().replace(/^u\//i, ''),
        },
        active_city: startingCity,
        joined_cities: [...new Set([...(existingProfile?.joined_cities ?? []), startingCity])],
        profile_completed: true,
        presence: 'online',
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    setSaving(false);

    if (upsertErr) {
      if (
        upsertErr.code === '23505' ||
        upsertErr.message.toLowerCase().includes('username')
      ) {
        setError('That @username is already taken. Try another handle.');
      } else {
        setError(upsertErr.message);
      }
      return;
    }

    onComplete();
  }

  return (
    <div className="w-full max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent-text)]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Final Step</span>
          </span>
          <h1 className="mt-2.5 text-xl sm:text-2xl font-extrabold tracking-tight">
            Welcome to CityCircle
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Your City. Your Circle. Only your <strong className="text-[var(--text)]">@username</strong>,
            avatar, and interests appear publicly.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Log Out</span>
        </button>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-5">
        <StartingCityPicker value={startingCity} onChange={setStartingCity} />
        {/* Modern Anime Avatar Picker & Customizer */}
        <AvatarPicker
          avatarUrl={avatarUrl}
          avatarIcon={avatarIcon}
          userId={user.id}
          preferredGenderFilter={
            gender === 'Female'
              ? 'female'
              : gender === 'Male'
                ? 'male'
                : 'all'
          }
          onChange={(nextUrl, nextIcon) => {
            setAvatarUrl(nextUrl);
            setAvatarIcon(nextIcon);
          }}
          onError={(msg) => setError(msg)}
        />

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
              placeholder="hyderabad_techie"
              required
              maxLength={24}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] pl-8 pr-3.5 text-sm font-medium text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Your public handle:{' '}
            <strong className="text-[var(--accent-text)]">
              @{cleanedPreview || 'your_handle'}
            </strong>
          </p>
        </div>

        {/* Private personal details */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/45 p-4 space-y-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
            <Lock className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>Private details — never displayed on your public profile</span>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Full Name
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your real name"
              required
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>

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
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              >
                {GENDER_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Short Bio */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Short Bio (Optional)
          </label>
          <input
            type="text"
            value={bio}
            maxLength={160}
            onChange={(e) => setBio(e.target.value)}
            placeholder="AI builder, Irani chai fan, weekend badminton"
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
        </div>

        {/* City Interests */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Pick Your City Interests (at least 1)
            </label>
            <span className="text-xs font-semibold text-[var(--accent-text)]">
              {selectedInterests.length} selected
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {INTERESTS.map((item) => {
              const selected = selectedInterests.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleInterest(item.id)}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]/60'
                  }`}
                >
                  <span>{item.emoji}</span>
                  <span>{item.label}</span>
                  {selected && <Check className="h-3.5 w-3.5" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Socials */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Instagram (optional)
            </label>
            <input
              type="text"
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              placeholder="@handle"
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              LinkedIn (optional)
            </label>
            <input
              type="text"
              value={linkedin}
              onChange={(e) => setLinkedin(e.target.value)}
              placeholder="in/username"
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Reddit (optional)
            </label>
            <input
              type="text"
              value={reddit}
              onChange={(e) => setReddit(e.target.value)}
              placeholder="u/username"
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-bold text-[var(--accent-contrast)] transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Saving your profile…</span>
            </>
          ) : (
            <span>Enter CityCircle</span>
          )}
        </button>
      </form>
    </div>
  );
}
