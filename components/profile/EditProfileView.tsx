'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Loader2,
} from 'lucide-react';
import AvatarPicker from '@/components/AvatarPicker';
import UserAvatar from '@/components/UserAvatar';
import { AVATAR_ICONS, INTERESTS } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

interface EditProfileViewProps {
  profile: Profile;
  isLocalPreview?: boolean;
  onBack: () => void;
  onProfileUpdated: (next: Profile) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const INPUT_CLASS =
  'min-h-[44px] w-full rounded-xl border border-white/10 bg-black px-3.5 text-sm text-white placeholder:text-zinc-600 outline-none transition focus:border-white/35';

export default function EditProfileView({
  profile,
  isLocalPreview = false,
  onBack,
  onProfileUpdated,
  onNotify,
}: EditProfileViewProps) {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    profile.avatar_url
  );
  const [avatarIcon, setAvatarIcon] = useState<string>(
    profile.avatar_icon || AVATAR_ICONS[0]
  );
  const [bio, setBio] = useState(profile.bio || '');
  const [statusText, setStatusText] = useState(profile.status_text || '');
  const [interests, setInterests] = useState<string[]>(
    profile.interests || []
  );
  const [instagram, setInstagram] = useState(
    profile.socials?.instagram || ''
  );
  const [linkedin, setLinkedin] = useState(profile.socials?.linkedin || '');
  const [reddit, setReddit] = useState(profile.socials?.reddit || '');

  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const preferredGenderFilter =
    profile.gender === 'Female'
      ? 'female'
      : profile.gender === 'Male'
        ? 'male'
        : 'all';

  function toggleInterest(id: string) {
    setInterests((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (interests.length < 1) {
      onNotify('Select at least 1 Hyderabad interest.', 'error');
      return;
    }

    const socials = {
      ...profile.socials,
      instagram: instagram.trim().replace(/^@+/, ''),
      linkedin: linkedin.trim(),
      reddit: reddit.trim().replace(/^u\//i, ''),
    };

    const updatedRecord: Profile = {
      ...profile,
      avatar_url: avatarUrl,
      avatar_icon: avatarIcon,
      bio: bio.trim(),
      status_text: statusText.trim(),
      interests,
      socials,
      updated_at: new Date().toISOString(),
    };

    if (isLocalPreview) {
      onProfileUpdated(updatedRecord);
      onNotify('Profile updated!', 'success');
      onBack();
      return;
    }

    setSaving(true);
    const { data, error } = await supabase
      .from('profiles')
      .update({
        avatar_url: updatedRecord.avatar_url,
        avatar_icon: updatedRecord.avatar_icon,
        bio: updatedRecord.bio,
        status_text: updatedRecord.status_text,
        interests: updatedRecord.interests,
        socials: updatedRecord.socials,
      })
      .eq('id', profile.id)
      .select('*')
      .single();
    setSaving(false);

    if (error || !data) {
      onNotify(error?.message || 'Could not save profile.', 'error');
      return;
    }

    onProfileUpdated(data as Profile);
    onNotify('Profile updated!', 'success');
    onBack();
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="-ml-1 inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-2 text-sm font-bold text-white transition hover:bg-white/[0.06] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Edit Profile</span>
        </button>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white px-5 text-sm font-extrabold text-black transition hover:bg-zinc-200 disabled:opacity-60 cursor-pointer"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4" strokeWidth={2.5} />
          )}
          <span>{saving ? 'Saving…' : 'Save'}</span>
        </button>
      </header>

      {/* Avatar */}
      <section className="flex flex-col items-center gap-3 pt-1">
        <UserAvatar
          avatarUrl={avatarUrl}
          avatarIcon={avatarIcon}
          username={profile.username}
          size="xl"
          className="ring-2 ring-white/10"
        />
        <button
          type="button"
          onClick={() => setAvatarPickerOpen((prev) => !prev)}
          aria-expanded={avatarPickerOpen}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 text-xs font-bold text-white transition hover:border-white/30 hover:bg-white/[0.09] cursor-pointer"
        >
          <Camera className="h-3.5 w-3.5" />
          <span>Change Avatar</span>
        </button>
      </section>

      {avatarPickerOpen && (
        <section className="rounded-2xl border border-white/10 bg-[#060606] p-4">
          <AvatarPicker
            avatarUrl={avatarUrl}
            avatarIcon={avatarIcon}
            userId={profile.id}
            isLocalPreview={isLocalPreview}
            preferredGenderFilter={preferredGenderFilter}
            onChange={(nextUrl, nextIcon) => {
              setAvatarUrl(nextUrl);
              setAvatarIcon(nextIcon);
            }}
            onError={(msg) => msg && onNotify(msg, 'error')}
          />
        </section>
      )}

      {/* Bio & Status */}
      <section className="space-y-4 rounded-2xl border border-white/10 bg-[#060606] p-4">
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="profile-bio"
              className="text-xs font-bold text-zinc-300"
            >
              Public Bio
            </label>
            <span className="text-[10px] font-semibold text-zinc-600">
              {bio.length}/160
            </span>
          </div>
          <textarea
            id="profile-bio"
            rows={3}
            maxLength={160}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Tell Hyderabad what you build, eat, or play…"
            className="w-full rounded-xl border border-white/10 bg-black p-3.5 text-sm text-white placeholder:text-zinc-600 outline-none transition focus:border-white/35"
          />
        </div>

        <div>
          <label
            htmlFor="profile-status"
            className="mb-1.5 block text-xs font-bold text-zinc-300"
          >
            &ldquo;Up For It Today&rdquo; Status
          </label>
          <input
            id="profile-status"
            type="text"
            maxLength={80}
            value={statusText}
            onChange={(e) => setStatusText(e.target.value)}
            placeholder="Irani chai @ 6 PM ☕ or weekend badminton"
            className={INPUT_CLASS}
          />
        </div>
      </section>

      {/* Circles / Interests */}
      <section className="space-y-3 rounded-2xl border border-white/10 bg-[#060606] p-4">
        <div>
          <h2 className="text-xs font-bold text-zinc-300">
            Circles / Interests
          </h2>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Pick what you want to see and meet people for in Hyderabad.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {INTERESTS.map((item) => {
            const active = interests.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleInterest(item.id)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'border-white bg-white text-black'
                    : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25 hover:text-white'
                }`}
              >
                <span>{item.emoji}</span>
                <span>{item.label}</span>
                {active && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
              </button>
            );
          })}
        </div>
      </section>

      {/* Social Links */}
      <section className="space-y-3 rounded-2xl border border-white/10 bg-[#060606] p-4">
        <h2 className="text-xs font-bold text-zinc-300">Social Links</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="profile-instagram"
              className="mb-1.5 block text-[11px] font-semibold text-zinc-500"
            >
              Instagram
            </label>
            <input
              id="profile-instagram"
              type="text"
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              placeholder="@handle"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label
              htmlFor="profile-linkedin"
              className="mb-1.5 block text-[11px] font-semibold text-zinc-500"
            >
              LinkedIn
            </label>
            <input
              id="profile-linkedin"
              type="text"
              value={linkedin}
              onChange={(e) => setLinkedin(e.target.value)}
              placeholder="in/username"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label
              htmlFor="profile-reddit"
              className="mb-1.5 block text-[11px] font-semibold text-zinc-500"
            >
              Reddit
            </label>
            <input
              id="profile-reddit"
              type="text"
              value={reddit}
              onChange={(e) => setReddit(e.target.value)}
              placeholder="u/username"
              className={INPUT_CLASS}
            />
          </div>
        </div>
      </section>
    </form>
  );
}
