'use client';

import { useState, useRef } from 'react';
import {
  Bookmark,
  Shield,
  Palette,
  Sun,
  Moon,
  Upload,
  Check,
  Ban,
  LogOut,
  FileText,
} from 'lucide-react';
import type {
  AccountPrivacy,
  ColorMode,
  DmPolicy,
  Post,
  Profile,
  ThemePaletteId,
} from '@/lib/types';
import {
  AVATARS,
  INTERESTS,
  LOOKING_FOR_TAGS,
  THEME_PALETTES,
} from '@/lib/constants';
import Link from 'next/link';
import { uploadMediaFile, isSafePersistedMediaUrl } from '@/lib/media';
import { isStaffRole } from '@/lib/rbac';
import { Avatar } from './Avatar';

interface ProfileViewProps {
  currentUser: Profile;
  myPosts: Post[];
  savedPosts: Post[];
  blockedProfiles: Profile[];
  palette: ThemePaletteId;
  colorMode: ColorMode;
  onChangePalette: (p: ThemePaletteId) => void;
  onToggleColorMode: () => void;
  onUpdateProfile: (updates: Partial<Profile>) => Promise<void>;
  onUnblock: (blockedId: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  renderPost: (post: Post) => React.ReactNode;
  onNotify?: (message: string) => void;
}

export function ProfileView({
  currentUser,
  myPosts,
  savedPosts,
  blockedProfiles,
  palette,
  colorMode,
  onChangePalette,
  onToggleColorMode,
  onUpdateProfile,
  onUnblock,
  onSignOut,
  renderPost,
  onNotify,
}: ProfileViewProps) {
  const [subTab, setSubTab] = useState<'posts' | 'saved' | 'edit' | 'settings'>('posts');
  const fileRef = useRef<HTMLInputElement>(null);

  // Edit Profile form
  const [fullName, setFullName] = useState(currentUser.full_name || '');
  const [bio, setBio] = useState(currentUser.bio || '');
  const [statusToday, setStatusToday] = useState(currentUser.status_today || '');
  const [avatarEmoji, setAvatarEmoji] = useState(currentUser.avatar_emoji || '🦊');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    currentUser.avatar_url ?? null
  );
  const [interests, setInterests] = useState<string[]>(currentUser.interests ?? []);
  const [lookingFor, setLookingFor] = useState<string[]>(
    currentUser.socials?.looking_for ?? []
  );
  const [instagram, setInstagram] = useState(currentUser.socials?.instagram ?? '');
  const [linkedin, setLinkedin] = useState(currentUser.socials?.linkedin ?? '');
  const [reddit, setReddit] = useState(currentUser.socials?.reddit ?? '');
  const [facebook, setFacebook] = useState(currentUser.socials?.facebook ?? '');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError(null);
    setUploadingAvatar(true);
    try {
      const url = await uploadMediaFile({
        file,
        filename: file.name,
        folder: 'avatars',
        userId: currentUser.id,
        compressImageMaxDim: 320,
      });
      if (!isSafePersistedMediaUrl(url)) {
        throw new Error('Upload produced an invalid avatar URL.');
      }
      setAvatarUrl(url);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not upload avatar image.';
      setAvatarError(msg);
      onNotify?.(msg);
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    await onUpdateProfile({
      full_name: fullName.trim() || currentUser.full_name,
      bio: bio.trim(),
      status_today: statusToday.trim(),
      avatar_emoji: avatarEmoji,
      avatar_url: avatarUrl,
      interests,
      socials: {
        instagram: instagram.trim(),
        linkedin: linkedin.trim(),
        reddit: reddit.trim(),
        facebook: facebook.trim(),
        looking_for: lookingFor,
      },
    });
    setSaving(false);
    setSavedNotice('Profile updated!');
    setTimeout(() => setSavedNotice(''), 2500);
  }

  return (
    <div className="space-y-4">
      {/* Own Profile Summary Header */}
      <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar profile={currentUser} size="lg" showPresence />
          <div>
            <h2 className="text-lg font-bold">@{currentUser.username}</h2>
            <p className="text-xs text-[var(--hc-muted)]">
              Private name: <strong className="text-[var(--hc-text)]">{currentUser.full_name}</strong> (only visible to you)
            </p>
            {currentUser.bio && (
              <p className="text-xs text-[var(--hc-muted)] mt-1 max-w-md">
                {currentUser.bio}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isStaffRole(currentUser.role) && !currentUser.is_suspended && (
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--hc-accent-border)] bg-[var(--hc-accent-soft)] text-[var(--hc-accent)] text-xs font-semibold hover:opacity-90 transition"
            >
              <Shield className="w-3.5 h-3.5" /> Admin Portal
            </Link>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-xs font-semibold hover:text-rose-500 hover:border-rose-500/30 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 bg-[var(--hc-surface)] border border-[var(--hc-border)] p-1 rounded-xl text-xs font-semibold">
        <button
          type="button"
          onClick={() => setSubTab('posts')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer ${
            subTab === 'posts'
              ? 'bg-[var(--hc-accent)] text-white'
              : 'text-[var(--hc-muted)]'
          }`}
        >
          <FileText className="w-3.5 h-3.5" /> My Posts ({myPosts.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('saved')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer ${
            subTab === 'saved'
              ? 'bg-[var(--hc-accent)] text-white'
              : 'text-[var(--hc-muted)]'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" /> Saved ({savedPosts.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('edit')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer ${
            subTab === 'edit'
              ? 'bg-[var(--hc-accent)] text-white'
              : 'text-[var(--hc-muted)]'
          }`}
        >
          Edit Profile
        </button>
        <button
          type="button"
          onClick={() => setSubTab('settings')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer ${
            subTab === 'settings'
              ? 'bg-[var(--hc-accent)] text-white'
              : 'text-[var(--hc-muted)]'
          }`}
        >
          <Shield className="w-3.5 h-3.5" /> Privacy &amp; Themes
        </button>
      </div>

      {/* MY POSTS */}
      {subTab === 'posts' && (
        <div className="space-y-3">
          {myPosts.length === 0 ? (
            <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-8 text-center text-xs text-[var(--hc-muted)]">
              You haven&apos;t published any posts yet. Use the Public or Private feed to create your first post!
            </div>
          ) : (
            myPosts.map(renderPost)
          )}
        </div>
      )}

      {/* SAVED POSTS */}
      {subTab === 'saved' && (
        <div className="space-y-3">
          {savedPosts.length === 0 ? (
            <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-8 text-center text-xs text-[var(--hc-muted)]">
              No saved posts yet. Tap Save on any post to bookmark it here.
            </div>
          ) : (
            savedPosts.map(renderPost)
          )}
        </div>
      )}

      {/* EDIT PROFILE */}
      {subTab === 'edit' && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-5 space-y-4"
        >
          <h3 className="text-sm font-bold">Profile &amp; Linked Socials</h3>

          <div className="flex items-center gap-3 p-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
            <div className="w-14 h-14 rounded-2xl bg-[var(--hc-accent-soft)] border border-[var(--hc-accent-border)] text-2xl flex items-center justify-center overflow-hidden">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt="Avatar"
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
                className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] cursor-pointer"
              >
                🎲 Random Icon
              </button>
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] disabled:opacity-50 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />{' '}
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
          {avatarError && (
            <p className="text-xs px-3 py-2 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-500">
              {avatarError}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[var(--hc-muted)] mb-1">
                Full Name (private)
              </label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--hc-muted)] mb-1">
                Up For It Today
              </label>
              <input
                value={statusToday}
                onChange={(e) => setStatusToday(e.target.value)}
                placeholder="e.g. Evening chai or Valorant duo"
                className="w-full rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--hc-muted)] mb-1">
              Bio
            </label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={2}
              placeholder="Builder in Hyderabad, biryani connoisseur..."
              className="w-full rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
            />
          </div>

          <div>
            <p className="text-[11px] font-medium text-[var(--hc-muted)] mb-1.5">
              Looking for:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {LOOKING_FOR_TAGS.map((tag) => {
                const active = lookingFor.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setLookingFor((prev) =>
                        prev.includes(tag)
                          ? prev.filter((t) => t !== tag)
                          : [...prev, tag]
                      )
                    }
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                      active
                        ? 'bg-[var(--hc-accent)] text-white border-[var(--hc-accent)]'
                        : 'bg-[var(--hc-surface-2)] text-[var(--hc-muted)] border-[var(--hc-border)]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-medium text-[var(--hc-muted)] mb-1.5">
              Interests:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {INTERESTS.map((i) => {
                const active = interests.includes(i.id);
                return (
                  <button
                    key={i.id}
                    type="button"
                    onClick={() =>
                      setInterests((prev) =>
                        prev.includes(i.id)
                          ? prev.filter((x) => x !== i.id)
                          : [...prev, i.id]
                      )
                    }
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                      active
                        ? 'bg-[var(--hc-accent)] text-white border-[var(--hc-accent)]'
                        : 'bg-[var(--hc-surface-2)] text-[var(--hc-muted)] border-[var(--hc-border)]'
                    }`}
                  >
                    {i.emoji} {i.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              placeholder="Instagram handle (e.g. @hyd_builder)"
              className="rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none"
            />
            <input
              value={linkedin}
              onChange={(e) => setLinkedin(e.target.value)}
              placeholder="LinkedIn username"
              className="rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none"
            />
            <input
              value={reddit}
              onChange={(e) => setReddit(e.target.value)}
              placeholder="Reddit (e.g. u/hydfoodie)"
              className="rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none"
            />
            <input
              value={facebook}
              onChange={(e) => setFacebook(e.target.value)}
              placeholder="Facebook profile"
              className="rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none"
            />
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            {savedNotice && (
              <span className="text-xs text-emerald-500 font-semibold inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> {savedNotice}
              </span>
            )}
          </div>
        </form>
      )}

      {/* PRIVACY, DM SETTINGS, COLOR THEMES & BLOCKED USERS */}
      {subTab === 'settings' && (
        <div className="space-y-4">
          {/* Privacy & DMs */}
          <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-[var(--hc-accent)]" />
              Privacy &amp; Direct Message Settings
            </h3>

            <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-b border-[var(--hc-border)]">
              <div>
                <p className="text-xs font-semibold">Account Privacy</p>
                <p className="text-[11px] text-[var(--hc-muted)]">
                  Private accounts lock your profile timeline for non-Friends.
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] p-0.5 text-xs font-semibold">
                {(['public', 'private'] as AccountPrivacy[]).map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onUpdateProfile({ account_privacy: val })}
                    className={`px-3 py-1 rounded-lg capitalize cursor-pointer ${
                      currentUser.account_privacy === val
                        ? 'bg-[var(--hc-accent)] text-white'
                        : 'text-[var(--hc-muted)]'
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 py-1">
              <div>
                <p className="text-xs font-semibold">Direct Message Policy</p>
                <p className="text-[11px] text-[var(--hc-muted)]">
                  Route DMs from non-Friends into your Requests tab or allow everyone.
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] p-0.5 text-xs font-semibold">
                {(
                  [
                    { id: 'requests', label: 'Request DM' },
                    { id: 'everyone', label: 'Everyone' },
                  ] as { id: DmPolicy; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateProfile({ dm_policy: opt.id })}
                    className={`px-3 py-1 rounded-lg cursor-pointer ${
                      currentUser.dm_policy === opt.id
                        ? 'bg-[var(--hc-accent)] text-white'
                        : 'text-[var(--hc-muted)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Dark Mode & 4-Palette Color Theme Picker */}
          <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-[var(--hc-accent)]" />
                Appearance &amp; Color Theme
              </h3>
              <button
                type="button"
                onClick={onToggleColorMode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-semibold cursor-pointer"
              >
                {colorMode === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400" /> Switch to Light
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-[var(--hc-accent)]" /> Switch to Dark
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {THEME_PALETTES.map((tp) => {
                const active = palette === tp.id;
                return (
                  <button
                    key={tp.id}
                    type="button"
                    onClick={() => onChangePalette(tp.id)}
                    className={`flex items-center gap-3 p-3 rounded-xl border text-left transition cursor-pointer ${
                      active
                        ? 'border-[var(--hc-accent)] bg-[var(--hc-accent-soft)]'
                        : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)] hover:border-[var(--hc-accent)]'
                    }`}
                  >
                    <span
                      className="w-8 h-8 rounded-xl shrink-0 shadow-xs"
                      style={{ backgroundColor: tp.swatch }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{tp.name}</p>
                      <p className="text-[11px] text-[var(--hc-muted)] truncate">
                        {tp.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Blocked Users */}
          <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Ban className="w-4 h-4 text-rose-500" />
              Blocked Users ({blockedProfiles.length})
            </h3>
            {blockedProfiles.length === 0 ? (
              <p className="text-xs text-[var(--hc-muted)]">
                You haven&apos;t blocked anyone.
              </p>
            ) : (
              <div className="space-y-2">
                {blockedProfiles.map((bp) => (
                  <div
                    key={bp.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)]"
                  >
                    <div className="flex items-center gap-2.5">
                      <Avatar profile={bp} size="xs" />
                      <span className="text-xs font-semibold">@{bp.username}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUnblock(bp.id)}
                      className="px-2.5 py-1 rounded-lg border border-[var(--hc-border)] text-xs font-semibold hover:border-[var(--hc-accent)] cursor-pointer"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
