'use client';

import { useRef, useState } from 'react';
import { Upload, LogOut, Sparkles, Check, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { AVATARS, INTERESTS } from '@/lib/constants';
import { uploadMediaFile, isSafePersistedMediaUrl } from '@/lib/media';
import type { AuthProvider } from '@/lib/types';

export interface ProfileOnboardingProps {
  userId: string;
  initialProvider?: AuthProvider;
  initialFullName?: string;
  initialUsername?: string;
  initialDob?: string;
  initialGender?: string;
  initialPhone?: string | null;
  initialInstagramId?: string | null;
  initialInstagramHandle?: string;
  initialLinkedin?: string;
  initialReddit?: string;
  initialFacebook?: string;
  initialAvatarEmoji?: string;
  initialAvatarUrl?: string | null;
  initialInterests?: string[];
  onCompleted: () => void;
  onSignOut: () => Promise<void>;
}

const PROVIDER_LABELS: Record<AuthProvider, string> = {
  email: 'Email',
  phone: 'Mobile OTP',
  google: 'Google',
  facebook: 'Facebook',
  instagram: 'Instagram',
};

export function ProfileOnboarding({
  userId,
  initialProvider = 'email',
  initialFullName = '',
  initialUsername = '',
  initialDob = '',
  initialGender = 'Prefer not to say',
  initialPhone = null,
  initialInstagramId = null,
  initialInstagramHandle = '',
  initialLinkedin = '',
  initialReddit = '',
  initialFacebook = '',
  initialAvatarEmoji = '🦊',
  initialAvatarUrl = null,
  initialInterests = ['food', 'tech'],
  onCompleted,
  onSignOut,
}: ProfileOnboardingProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState(initialFullName);
  const [username, setUsername] = useState(initialUsername);
  const [dob, setDob] = useState(initialDob);
  const [gender, setGender] = useState(initialGender || 'Prefer not to say');
  const [avatarEmoji, setAvatarEmoji] = useState(initialAvatarEmoji || '🦊');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [interests, setInterests] = useState<string[]>(
    initialInterests.length > 0 ? initialInterests : ['food', 'tech']
  );

  // Optional connected socials
  const [instagram, setInstagram] = useState(initialInstagramHandle);
  const [linkedin, setLinkedin] = useState(initialLinkedin);
  const [reddit, setReddit] = useState(initialReddit);
  const [facebook, setFacebook] = useState(initialFacebook);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  function toggleInterest(id: string) {
    setInterests((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setUploadingAvatar(true);
    try {
      const url = await uploadMediaFile({
        file,
        filename: file.name,
        folder: 'avatars',
        userId,
        compressImageMaxDim: 320,
      });
      if (!isSafePersistedMediaUrl(url)) {
        throw new Error('Could not generate a valid avatar URL.');
      }
      setAvatarUrl(url);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not upload profile photo.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const cleanFullName = fullName.trim();
    const cleanUsername = username
      .trim()
      .replace(/^@+/, '')
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .toLowerCase();

    if (!cleanFullName) {
      setErrorMsg('Please enter your private full name.');
      return;
    }

    if (cleanUsername.length < 3) {
      setErrorMsg(
        'Public @username must be at least 3 characters (letters, numbers, or _).'
      );
      return;
    }

    if (!dob.trim()) {
      setErrorMsg('Please enter your date of birth.');
      return;
    }

    if (!gender.trim()) {
      setErrorMsg('Please select your gender.');
      return;
    }

    if (interests.length === 0) {
      setErrorMsg('Please select at least 1 Hyderabad interest.');
      return;
    }

    setSaving(true);
    const payload: Record<string, unknown> = {
      id: userId,
      full_name: cleanFullName,
      username: cleanUsername,
      dob: dob.trim(),
      gender: gender.trim(),
      avatar_emoji: avatarEmoji,
      avatar_url: avatarUrl && isSafePersistedMediaUrl(avatarUrl) ? avatarUrl : null,
      interests,
      socials: {
        instagram: instagram.trim(),
        linkedin: linkedin.trim(),
        reddit: reddit.trim(),
        facebook: facebook.trim(),
      },
      presence: 'online',
      account_privacy: 'public',
      dm_policy: 'requests',
      auth_provider: initialProvider,
      profile_completed: true,
    };

    if (initialPhone) payload.phone = initialPhone;
    if (initialInstagramId) payload.instagram_id = initialInstagramId;

    const { error } = await supabase.from('profiles').upsert(payload);
    setSaving(false);

    if (error) {
      if (
        error.code === '23505' ||
        /duplicate key|unique constraint/i.test(error.message)
      ) {
        setErrorMsg(
          `@${cleanUsername} is already taken. Please pick a different public @username.`
        );
        return;
      }
      setErrorMsg(error.message);
      return;
    }

    onCompleted();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--hc-accent-soft)] text-[var(--hc-accent)] border border-[var(--hc-accent-border)] mb-1.5">
            <Sparkles className="w-3 h-3" />
            Verified via {PROVIDER_LABELS[initialProvider]}
          </span>
          <h1 className="text-xl font-bold tracking-tight">
            Complete Your HydCircle Profile
          </h1>
          <p className="text-xs text-[var(--hc-muted)] mt-0.5">
            Set your public @username, private details, and Hyderabad interests to enter the community.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onSignOut()}
          className="min-h-[40px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-xs font-semibold text-[var(--hc-muted)] hover:text-rose-500 hover:border-rose-500/35 shrink-0 cursor-pointer"
          title="Sign out and switch account"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Log out</span>
        </button>
      </div>

      {initialPhone && (
        <div className="text-xs px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 [html[data-mode=dark]_&]:text-emerald-300">
          Verified private phone: <strong>{initialPhone}</strong> (hidden from public profiles)
        </div>
      )}

      {/* Avatar Picker + Photo Upload */}
      <div className="flex items-center gap-3 p-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
        <div className="w-14 h-14 rounded-2xl bg-[var(--hc-accent)] text-white text-2xl flex items-center justify-center overflow-hidden shrink-0">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt="Profile avatar preview"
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
              setAvatarEmoji(AVATARS[Math.floor(Math.random() * AVATARS.length)]);
            }}
            className="min-h-[40px] text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] hover:border-[var(--hc-accent)] transition cursor-pointer"
          >
            🎲 Random Icon
          </button>
          <button
            type="button"
            disabled={uploadingAvatar}
            onClick={() => fileRef.current?.click()}
            className="min-h-[40px] inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] hover:border-[var(--hc-accent)] disabled:opacity-50 transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            {uploadingAvatar ? 'Uploading...' : 'Upload Photo'}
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

      {/* Required Identity Fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-medium text-[var(--hc-muted)] mb-1">
            Full Name (private) *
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
            @Username (public) *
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
            Date of Birth *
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
            Gender *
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

      {/* Required Hyderabad Interests (min 1) */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs font-medium text-[var(--hc-muted)]">
            Pick your Hyderabad interests * (at least 1)
          </p>
          <span className="text-[11px] font-semibold text-[var(--hc-accent)]">
            {interests.length} selected
          </span>
        </div>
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

      {/* Optional Connected Socials */}
      <div className="space-y-2 pt-2 border-t border-[var(--hc-border)]">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--hc-muted)]">
          Optional Connected Socials
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            value={instagram}
            onChange={(e) => setInstagram(e.target.value)}
            placeholder="Instagram (@handle)"
            className="w-full min-h-[40px] rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
          />
          <input
            value={linkedin}
            onChange={(e) => setLinkedin(e.target.value)}
            placeholder="LinkedIn (username or URL)"
            className="w-full min-h-[40px] rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
          />
          <input
            value={reddit}
            onChange={(e) => setReddit(e.target.value)}
            placeholder="Reddit (u/handle)"
            className="w-full min-h-[40px] rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
          />
          <input
            value={facebook}
            onChange={(e) => setFacebook(e.target.value)}
            placeholder="Facebook (profile handle)"
            className="w-full min-h-[40px] rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
          />
        </div>
      </div>

      {errorMsg && (
        <p
          role="alert"
          className="text-xs font-medium rounded-xl px-3 py-2 border bg-rose-500/10 text-rose-600 [html[data-mode=dark]_&]:text-rose-300 border-rose-500/25"
        >
          {errorMsg}
        </p>
      )}

      <button
        type="submit"
        disabled={saving || uploadingAvatar || interests.length === 0}
        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-[var(--hc-accent)] hover:opacity-90 disabled:opacity-55 text-white font-semibold py-2.5 rounded-xl text-sm transition cursor-pointer"
      >
        {saving ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Check className="w-4 h-4" />
        )}
        {saving ? 'Saving Profile...' : 'Complete Profile & Enter HydCircle'}
      </button>
    </form>
  );
}
