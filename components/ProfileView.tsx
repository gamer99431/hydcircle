'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Check,
  Edit3,
  Loader2,
  Lock,
  LogOut,
  Palette,
  Pin,
  Shield,
  Trash2,
} from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';
import AvatarPicker from '@/components/AvatarPicker';
import UserAvatar from '@/components/UserAvatar';
import { setHydCirclePalette } from '@/components/ThemeHydrator';
import {
  AVATAR_ICONS,
  DM_POLICY_OPTIONS,
  GENDER_OPTIONS,
  INTERESTS,
  PALETTES,
  PRESENCE_OPTIONS,
} from '@/lib/constants';
import {
  extractHashtags,
  extractMentions,
  formatRelativeTime,
} from '@/lib/feed-utils';
import { getRoleMeta, isStaffRole } from '@/lib/rbac';
import { supabase } from '@/lib/supabase';
import type {
  DmPolicy,
  Post,
  PostVisibility,
  PresenceStatus,
  Profile,
} from '@/lib/types';

interface ProfileViewProps {
  profile: Profile;
  posts: Post[];
  nowMs: number;
  isLocalPreview?: boolean;
  onProfileUpdated: (next: Profile) => void;
  onPresenceChange: (next: PresenceStatus) => void;
  onPostUpdated: (updated: Post) => void;
  onPostDeleted: (postId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function ProfileView({
  profile,
  posts,
  nowMs,
  isLocalPreview = false,
  onProfileUpdated,
  onPresenceChange,
  onPostUpdated,
  onPostDeleted,
  onNotify,
}: ProfileViewProps) {
  const router = useRouter();

  // Editable profile fields
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatar_url);
  const [avatarIcon, setAvatarIcon] = useState<string>(
    profile.avatar_icon || AVATAR_ICONS[0]
  );
  const [fullName, setFullName] = useState(profile.full_name || '');
  const [dob, setDob] = useState(profile.dob || '');
  const [gender, setGender] = useState(profile.gender || GENDER_OPTIONS[0]);
  const [bio, setBio] = useState(profile.bio || '');
  const [statusText, setStatusText] = useState(profile.status_text || '');
  const [interests, setInterests] = useState<string[]>(profile.interests || []);
  const [isPrivate, setIsPrivate] = useState<boolean>(profile.is_private);
  const [dmPolicy, setDmPolicy] = useState<DmPolicy>(profile.dm_policy);
  const [instagram, setInstagram] = useState(
    profile.socials?.instagram || ''
  );
  const [linkedin, setLinkedin] = useState(profile.socials?.linkedin || '');
  const [reddit, setReddit] = useState(profile.socials?.reddit || '');

  const [savingProfile, setSavingProfile] = useState(false);
  const [avatarStudioOpen, setAvatarStudioOpen] = useState(false);

  // My Posts manager state
  const [myPostsFilter, setMyPostsFilter] = useState<
    'all' | 'public' | 'private' | 'pinned'
  >('all');
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editVisibility, setEditVisibility] =
    useState<PostVisibility>('public');
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(
    null
  );

  const roleMeta = getRoleMeta(profile.role);
  const postCount = posts.filter((post) => post.author_id === profile.id).length;
  const realEmail =
    profile.email && !profile.email.endsWith('.hydcircle.local')
      ? profile.email
      : null;

  const myPosts = useMemo(() => {
    return posts
      .filter((p) => {
        if (p.author_id !== profile.id) return false;
        if (myPostsFilter === 'public') return p.visibility === 'public';
        if (myPostsFilter === 'private') return p.visibility === 'private';
        if (myPostsFilter === 'pinned') return p.is_pinned;
        return true;
      })
      .sort((a, b) => {
        if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
        return Date.parse(b.created_at) - Date.parse(a.created_at);
      });
  }, [myPostsFilter, posts, profile.id]);

  function toggleInterest(id: string) {
    setInterests((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (interests.length < 1) {
      onNotify('Select at least 1 Hyderabad interest.', 'error');
      return;
    }

    const updatedRecord: Profile = {
      ...profile,
      avatar_url: avatarUrl,
      avatar_icon: avatarIcon,
      full_name: fullName.trim(),
      dob: dob || null,
      gender,
      bio: bio.trim(),
      status_text: statusText.trim(),
      interests,
      is_private: isPrivate,
      dm_policy: dmPolicy,
      socials: {
        instagram: instagram.trim().replace(/^@+/, ''),
        linkedin: linkedin.trim(),
        reddit: reddit.trim().replace(/^u\//i, ''),
      },
      updated_at: new Date().toISOString(),
    };

    if (isLocalPreview) {
      onProfileUpdated(updatedRecord);
      onNotify('Profile & privacy settings saved!', 'success');
      return;
    }

    setSavingProfile(true);
    const { data, error } = await supabase
      .from('profiles')
      .update({
        avatar_url: updatedRecord.avatar_url,
        avatar_icon: updatedRecord.avatar_icon,
        full_name: updatedRecord.full_name,
        dob: updatedRecord.dob,
        gender: updatedRecord.gender,
        bio: updatedRecord.bio,
        status_text: updatedRecord.status_text,
        interests: updatedRecord.interests,
        is_private: updatedRecord.is_private,
        dm_policy: updatedRecord.dm_policy,
        socials: updatedRecord.socials,
      })
      .eq('id', profile.id)
      .select('*')
      .single();
    setSavingProfile(false);

    if (error || !data) {
      onNotify(error?.message || 'Could not save settings.', 'error');
      return;
    }

    onProfileUpdated(data as Profile);
    onNotify('Profile & privacy settings saved!', 'success');
  }

  async function handleTogglePinPost(post: Post) {
    const nextPinned = !post.is_pinned;
    const optimistic = { ...post, is_pinned: nextPinned };
    onPostUpdated(optimistic);

    if (!isLocalPreview) {
      const { error } = await supabase
        .from('posts')
        .update({ is_pinned: nextPinned })
        .eq('id', post.id);
      if (error) {
        onPostUpdated(post);
        onNotify(error.message, 'error');
        return;
      }
    }
    onNotify(nextPinned ? 'Pinned post!' : 'Unpinned post.', 'info');
  }

  async function handleSavePostEdit(post: Post) {
    const clean = editContent.trim();
    if (post.post_type === 'text' && !clean) {
      onNotify('Post content cannot be empty.', 'error');
      return;
    }

    const hashtags = extractHashtags(clean);
    const mentions = extractMentions(clean);
    const updatedLocal: Post = {
      ...post,
      content: clean,
      visibility: editVisibility,
      hashtags,
      mentions,
      updated_at: new Date().toISOString(),
    };

    if (isLocalPreview) {
      onPostUpdated(updatedLocal);
      setEditingPostId(null);
      onNotify('Post updated!', 'success');
      return;
    }

    const { data, error } = await supabase
      .from('posts')
      .update({
        content: clean,
        visibility: editVisibility,
        hashtags,
        mentions,
      })
      .eq('id', post.id)
      .select('*')
      .single();

    if (error || !data) {
      onNotify(error?.message || 'Could not update post.', 'error');
      return;
    }

    onPostUpdated(data as Post);
    setEditingPostId(null);
    onNotify('Post updated!', 'success');
  }

  async function handleConfirmDeleteOwnPost(postId: string) {
    if (!isLocalPreview) {
      const { error } = await supabase.from('posts').delete().eq('id', postId);
      if (error) {
        onNotify(error.message, 'error');
        return;
      }
    }
    setConfirmDeletePostId(null);
    onPostDeleted(postId);
    onNotify('Post deleted.', 'info');
  }

  async function handleLogOut() {
    await supabase.auth.signOut();
    router.replace('/signup?mode=login');
  }

  return (
    <div className="space-y-4">
      {/* 1. Option G Profile Header, Edit Avatar Studio & Compact Theme Strip */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              aria-label="Edit avatar"
              aria-expanded={avatarStudioOpen}
              onClick={() => setAvatarStudioOpen((prev) => !prev)}
              className="group relative shrink-0 cursor-pointer"
            >
              <UserAvatar
                avatarUrl={avatarUrl}
                avatarIcon={avatarIcon}
                username={profile.username}
                size="xl"
              />
              <span className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] ring-2 ring-[var(--surface)] transition group-hover:scale-110">
                <Edit3 className="h-3.5 w-3.5" />
              </span>
            </button>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-extrabold text-[var(--text)]">
                  @{profile.username}
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${roleMeta.badgeClass}`}
                >
                  <span>{roleMeta.emoji}</span>
                  <span>{roleMeta.label}</span>
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {postCount} {postCount === 1 ? 'post' : 'posts'} &middot;{' '}
                <button
                  type="button"
                  aria-expanded={avatarStudioOpen}
                  onClick={() => setAvatarStudioOpen((prev) => !prev)}
                  className="font-bold text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  {avatarStudioOpen ? 'Close Avatar Studio' : 'Edit Avatar'}
                </button>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isStaffRole(profile.role) && (
              <Link
                href="/admin"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/12 px-3 text-xs font-bold text-[var(--warning)] hover:opacity-90"
              >
                <Shield className="h-3.5 w-3.5" />
                <span>Admin</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => void handleLogOut()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Log Out</span>
            </button>
          </div>
        </div>

        {/* Collapsible Modern Anime Avatar Presets & Custom Avatar Studio */}
        {avatarStudioOpen && (
          <div className="pt-1">
            <AvatarPicker
              avatarUrl={avatarUrl}
              avatarIcon={avatarIcon}
              userId={profile.id}
              isLocalPreview={isLocalPreview}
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
              onError={(msg) => msg && onNotify(msg, 'error')}
            />
          </div>
        )}

        {/* Compact Theme Row: Light/Dark Toggle + Palette Dots */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Palette className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span className="text-xs font-bold text-[var(--text)]">Theme</span>
            <div className="ml-1 flex items-center gap-1.5">
              {PALETTES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  title={p.name}
                  aria-label={`Use ${p.name} palette`}
                  onClick={() => setHydCirclePalette(p.id)}
                  className="h-5 w-5 rounded-full border border-[var(--border)] transition hover:scale-115 cursor-pointer"
                  style={{
                    background:
                      p.id === 'mono'
                        ? 'linear-gradient(135deg, #000000 50%, #ffffff 50%)'
                        : p.darkSwatch,
                  }}
                />
              ))}
            </div>
          </div>

          <ThemeToggle compact />
        </div>
      </section>

      {/* 2. Privacy, Presence & Private Account Details Form */}
      <form
        onSubmit={(e) => void handleSaveSettings(e)}
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs space-y-5"
      >
        <h2 className="text-base font-extrabold text-[var(--text)]">
          Privacy, Presence &amp; Account Details
        </h2>

        {/* Privacy & DM Policy Toggles */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/65 p-3.5 space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
              Account Privacy
            </p>
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
              <button
                type="button"
                onClick={() => setIsPrivate(false)}
                className={`min-h-[36px] rounded-lg text-xs font-bold cursor-pointer ${
                  !isPrivate
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Public
              </button>
              <button
                type="button"
                onClick={() => setIsPrivate(true)}
                className={`min-h-[36px] rounded-lg text-xs font-bold cursor-pointer ${
                  isPrivate
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Private
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/65 p-3.5 space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
              Who Can Send You DMs
            </p>
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
              {DM_POLICY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDmPolicy(opt.id)}
                  className={`min-h-[36px] rounded-lg text-xs font-bold cursor-pointer ${
                    dmPolicy === opt.id
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Presence & Up For It Today */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/65 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
              Live Presence
            </span>
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
              {PRESENCE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onPresenceChange(opt.id)}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold cursor-pointer ${
                    profile.presence === opt.id
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${opt.dotClass}`} />
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              &ldquo;Up For It Today&rdquo; Status
            </label>
            <input
              type="text"
              maxLength={80}
              value={statusText}
              onChange={(e) => setStatusText(e.target.value)}
              placeholder="Irani chai @ 6 PM ☕ or weekend badminton"
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs sm:text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>

        {/* Public Bio, Interests & Socials */}
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Public Bio
          </label>
          <input
            type="text"
            maxLength={160}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Tell Hyderabad what you build, eat, or play…"
            className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Hyderabad Interests
          </label>
          <div className="flex flex-wrap gap-1.5">
            {INTERESTS.map((item) => {
              const active = interests.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleInterest(item.id)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                  }`}
                >
                  <span>{item.emoji}</span>
                  <span>{item.label}</span>
                  {active && <Check className="h-3.5 w-3.5" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              Instagram (optional)
            </label>
            <input
              type="text"
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              placeholder="@handle"
              className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              LinkedIn (optional)
            </label>
            <input
              type="text"
              value={linkedin}
              onChange={(e) => setLinkedin(e.target.value)}
              placeholder="in/username"
              className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              Reddit (optional)
            </label>
            <input
              type="text"
              value={reddit}
              onChange={(e) => setReddit(e.target.value)}
              placeholder="u/username"
              className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>

        {/* Private Account Section (Strictly visible only to self) */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/55 p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--text)]">
              <Lock className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>Private Account Details (Only visible to you)</span>
            </span>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {realEmail && (
                <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 font-semibold text-[var(--text-muted)]">
                  {realEmail}
                </span>
              )}
              {profile.phone && (
                <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 font-semibold text-[var(--text-muted)]">
                  {profile.phone}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Full Name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs sm:text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Date of Birth
              </label>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs sm:text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs sm:text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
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

        <button
          type="submit"
          disabled={savingProfile}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-contrast)] transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
        >
          {savingProfile ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Saving Settings…</span>
            </>
          ) : (
            <span>Save Profile Settings</span>
          )}
        </button>
      </form>

      {/* 3. My Posts Manager */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-[var(--text)]">
            My Posts
          </h2>

          <div className="flex flex-wrap gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'public', label: 'Public' },
                { id: 'private', label: 'Friends' },
                { id: 'pinned', label: 'Pinned' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setMyPostsFilter(f.id)}
                className={`min-h-[32px] rounded-lg px-2.5 text-xs font-bold cursor-pointer ${
                  myPostsFilter === f.id
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {myPosts.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--text-muted)]">
            No posts in this filter yet.
          </p>
        ) : (
          <div className="space-y-3">
            {myPosts.map((p) => {
              const isEditing = editingPostId === p.id;
              return (
                <div
                  key={p.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-bold text-[var(--accent-text)]">
                        {p.visibility === 'private' ? 'Friends' : 'Public'}
                      </span>
                      {p.is_pinned && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-bold text-[var(--text)]">
                          <Pin className="h-3 w-3 text-[var(--accent-text)]" />
                          <span>Pinned</span>
                        </span>
                      )}
                      <span className="text-[var(--text-muted)]">
                        {formatRelativeTime(p.created_at, nowMs)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleTogglePinPost(p)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-bold text-[var(--text)] cursor-pointer"
                      >
                        <Pin className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                        <span>{p.is_pinned ? 'Unpin' : 'Pin'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingPostId(p.id);
                          setEditContent(p.content);
                          setEditVisibility(p.visibility);
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-bold text-[var(--text)] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfirmDeletePostId(p.id)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 text-xs font-bold text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2.5">
                      <textarea
                        rows={3}
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-xs sm:text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs">
                          <button
                            type="button"
                            onClick={() => setEditVisibility('public')}
                            className={`min-h-[32px] rounded-lg px-2.5 font-bold cursor-pointer ${
                              editVisibility === 'public'
                                ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            Public
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditVisibility('private')}
                            className={`min-h-[32px] rounded-lg px-2.5 font-bold cursor-pointer ${
                              editVisibility === 'private'
                                ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            Friends
                          </button>
                        </div>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingPostId(null)}
                            className="min-h-[34px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSavePostEdit(p)}
                            className="min-h-[34px] rounded-xl bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-contrast)] cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap break-words text-xs sm:text-sm leading-relaxed text-[var(--text)]">
                      {p.content || `(${p.post_type} post)`}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* In-Page Confirm Delete Own Post Modal */}
      {confirmDeletePostId && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmDeletePostId(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl space-y-4"
          >
            <h3 className="text-base font-extrabold text-[var(--text)]">
              Delete your post?
            </h3>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              This post and its replies will be permanently deleted.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeletePostId(null)}
                className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleConfirmDeleteOwnPost(confirmDeletePostId)
                }
                className="min-h-[40px] rounded-xl bg-rose-600 px-4 text-xs font-bold text-white cursor-pointer"
              >
                Delete Post
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
