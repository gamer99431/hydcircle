'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Eye,
  Grid,
  Image as ImageIcon,
  Lock,
  MessageCircle,
  Share2,
  ShieldBan,
  Sparkles,
  User as UserIcon,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { INTERESTS, PRESENCE_OPTIONS } from '@/lib/constants';
import { formatRelativeTime } from '@/lib/feed-utils';
import { getRoleMeta, isStaffRole } from '@/lib/rbac';
import { supabase } from '@/lib/supabase';
import type {
  Friendship,
  Post,
  PublicProfile,
} from '@/lib/types';

interface UserPopupsProps {
  targetUser: PublicProfile | null;
  currentUserId: string;
  posts: Post[];
  friendships: Friendship[];
  nowMs: number;
  isLocalPreview?: boolean;
  onClose: () => void;
  onFriendshipAdded: (friendship: Friendship) => void;
  onFriendshipUpdated: (friendship: Friendship) => void;
  onMessageUser: (userId: string) => void;
  onUserBlocked: (userId: string, username: string) => void;
  onOpenOwnProfileTab: () => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function UserPopups({
  targetUser,
  currentUserId,
  posts,
  friendships,
  nowMs,
  isLocalPreview = false,
  onClose,
  onFriendshipAdded,
  onFriendshipUpdated,
  onMessageUser,
  onUserBlocked,
  onOpenOwnProfileTab,
  onNotify,
}: UserPopupsProps) {
  const [viewMode, setViewMode] = useState<'actions' | 'pfp' | 'profile'>(
    'actions'
  );
  const [profileTab, setProfileTab] = useState<'all' | 'media' | 'private'>(
    'all'
  );
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (!targetUser) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, targetUser]);

  const relationship = useMemo(() => {
    if (!targetUser) return null;
    return (
      friendships.find(
        (f) =>
          (f.requester_id === currentUserId &&
            f.addressee_id === targetUser.id) ||
          (f.requester_id === targetUser.id &&
            f.addressee_id === currentUserId)
      ) ?? null
    );
  }, [currentUserId, friendships, targetUser]);

  if (!targetUser) return null;

  const isSelf = targetUser.id === currentUserId;
  const isFriend = relationship?.status === 'accepted';
  const isOutgoingPending =
    relationship?.status === 'pending' &&
    relationship.requester_id === currentUserId;
  const isIncomingPending =
    relationship?.status === 'pending' &&
    relationship.addressee_id === currentUserId;

  const canSeePrivatePosts = isSelf || isFriend;

  const authorPublicPosts = posts
    .filter(
      (p) => p.author_id === targetUser.id && p.visibility === 'public'
    )
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

  const authorMediaPosts = authorPublicPosts.filter(
    (p) =>
      p.post_type === 'image' ||
      p.post_type === 'video' ||
      p.post_type === 'gif'
  );

  const authorPrivatePosts = canSeePrivatePosts
    ? posts
        .filter(
          (p) => p.author_id === targetUser.id && p.visibility === 'private'
        )
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    : [];

  const presenceOpt =
    PRESENCE_OPTIONS.find((p) => p.id === targetUser.presence) ??
    PRESENCE_OPTIONS[2];
  const roleMeta = isStaffRole(targetUser.role)
    ? getRoleMeta(targetUser.role)
    : null;

  async function handleShareProfile() {
    if (!targetUser) return;
    const shareUrl = `${window.location.origin}/?u=${encodeURIComponent(
      targetUser.username
    )}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      onNotify(`Copied @${targetUser.username} profile link!`, 'success');
    } catch {
      onNotify(`Share link: ${shareUrl}`, 'info');
    }
  }

  async function handleFriendAction() {
    if (!targetUser || isSelf) return;

    const nowIso = new Date().toISOString();
    setWorking(true);

    if (isIncomingPending && relationship) {
      if (isLocalPreview) {
        onFriendshipUpdated({
          ...relationship,
          status: 'accepted',
          updated_at: nowIso,
        });
        setWorking(false);
        onNotify(`You and @${targetUser.username} are now Friends!`, 'success');
        return;
      }

      const { data, error } = await supabase
        .from('friendships')
        .update({ status: 'accepted' })
        .eq('id', relationship.id)
        .select('*')
        .single();
      setWorking(false);
      if (error || !data) {
        onNotify(error?.message || 'Could not accept request.', 'error');
        return;
      }
      onFriendshipUpdated(data as Friendship);
      onNotify(`You and @${targetUser.username} are now Friends!`, 'success');
      return;
    }

    if (!relationship || relationship.status === 'declined') {
      if (isLocalPreview) {
        onFriendshipAdded({
          id: `local-fr-${crypto.randomUUID()}`,
          requester_id: currentUserId,
          addressee_id: targetUser.id,
          status: 'pending',
          created_at: nowIso,
          updated_at: nowIso,
        });
        setWorking(false);
        onNotify(
          `Friend request sent to @${targetUser.username}!`,
          'success'
        );
        return;
      }

      const { data, error } = await supabase
        .from('friendships')
        .insert({
          requester_id: currentUserId,
          addressee_id: targetUser.id,
          status: 'pending',
        })
        .select('*')
        .single();
      setWorking(false);
      if (error || !data) {
        onNotify(error?.message || 'Could not send Friend request.', 'error');
        return;
      }
      onFriendshipAdded(data as Friendship);
      onNotify(`Friend request sent to @${targetUser.username}!`, 'success');
      return;
    }

    setWorking(false);
  }

  async function handleConfirmBlock() {
    if (!targetUser || isSelf) return;
    setWorking(true);

    if (!isLocalPreview) {
      const { error } = await supabase.from('blocks').upsert(
        {
          blocker_id: currentUserId,
          blocked_id: targetUser.id,
        },
        { onConflict: 'blocker_id,blocked_id' }
      );
      if (error) {
        setWorking(false);
        onNotify(error.message, 'error');
        return;
      }
    }

    setWorking(false);
    const blockedId = targetUser.id;
    const blockedHandle = targetUser.username;
    onClose();
    onUserBlocked(blockedId, blockedHandle);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`@${targetUser.username} quick actions`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl space-y-4"
      >
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setViewMode('pfp')}
              aria-label="View enlarged profile picture"
              className="relative shrink-0 cursor-pointer"
            >
              <UserAvatar
                avatarUrl={targetUser.avatar_url}
                avatarIcon={targetUser.avatar_icon}
                username={targetUser.username}
                size="xl"
              />
              <span
                className={`absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full ring-2 ring-[var(--surface)] ${presenceOpt.dotClass}`}
              />
            </button>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="truncate text-base sm:text-lg font-extrabold text-[var(--text)]">
                  @{targetUser.username}
                </h2>
                {roleMeta && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${roleMeta.badgeClass}`}
                  >
                    <span>{roleMeta.emoji}</span>
                    <span>{roleMeta.label}</span>
                  </span>
                )}
                {isFriend && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-[var(--success)]">
                    <UserCheck className="h-2.5 w-2.5" />
                    <span>Friends</span>
                  </span>
                )}
              </div>
              <p className="text-xs capitalize text-[var(--text-muted)]">
                {presenceOpt.label}
                {isSelf ? ' · Your public profile' : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close user popup"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {targetUser.bio && (
          <p className="text-xs sm:text-sm leading-relaxed text-[var(--text)]">
            {targetUser.bio}
          </p>
        )}

        {targetUser.status_text && (
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-text)]">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>Up for it today: {targetUser.status_text}</span>
          </div>
        )}

        {/* Mode 1: Enlarged PFP Lightbox */}
        {viewMode === 'pfp' && (
          <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-5 text-center">
            <div className="mx-auto flex justify-center">
              <UserAvatar
                avatarUrl={targetUser.avatar_url}
                avatarIcon={targetUser.avatar_icon}
                username={targetUser.username}
                size="hero"
                shape="rounded"
                className="shadow-md"
              />
            </div>
            <button
              type="button"
              onClick={() => setViewMode('actions')}
              className="inline-flex min-h-[40px] items-center rounded-xl bg-[var(--accent)] px-4 text-xs font-bold text-[var(--accent-contrast)] cursor-pointer"
            >
              Back to Quick Actions
            </button>
          </div>
        )}

        {/* Mode 2: Quick-Action Popup (All 6 Actions) */}
        {viewMode === 'actions' && !confirmBlock && (
          <>
            {targetUser.interests.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {targetUser.interests.map((id) => {
                  const meta = INTERESTS.find((i) => i.id === id);
                  return (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-muted)]"
                    >
                      <span>{meta?.emoji || '✨'}</span>
                      <span>{meta?.label || id}</span>
                    </span>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setViewMode('pfp')}
                className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
              >
                <Eye className="h-4 w-4 text-[var(--accent-text)]" />
                <span>View PFP</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('profile')}
                className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
              >
                <UserIcon className="h-4 w-4 text-[var(--accent-text)]" />
                <span>View Profile</span>
              </button>

              <button
                type="button"
                onClick={() => void handleShareProfile()}
                className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
              >
                <Share2 className="h-4 w-4 text-[var(--accent-text)]" />
                <span>Share Profile</span>
              </button>

              {isSelf ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenOwnProfileTab();
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-contrast)] cursor-pointer"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>My Profile Settings</span>
                </button>
              ) : isFriend ? (
                <span className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3.5 text-xs font-bold text-[var(--success)]">
                  <UserCheck className="h-4 w-4" />
                  <span>Friends</span>
                </span>
              ) : isOutgoingPending ? (
                <span className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-xs font-bold text-[var(--text-muted)]">
                  <Check className="h-4 w-4" />
                  <span>Friend Request Sent</span>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={working}
                  onClick={() => void handleFriendAction()}
                  className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-contrast)] hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>
                    {isIncomingPending
                      ? 'Accept Friend Request'
                      : 'Send Friend Request'}
                  </span>
                </button>
              )}

              {!isSelf && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const uid = targetUser.id;
                      onClose();
                      onMessageUser(uid);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    <MessageCircle className="h-4 w-4 text-[var(--accent-text)]" />
                    <span>Message</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmBlock(true)}
                    className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 text-xs font-bold text-[var(--danger)] hover:bg-rose-500/15 cursor-pointer"
                  >
                    <ShieldBan className="h-4 w-4" />
                    <span>Block User</span>
                  </button>
                </>
              )}
            </div>
          </>
        )}

        {/* In-Popup Block Confirmation */}
        {confirmBlock && !isSelf && (
          <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--text)]">
              Block @{targetUser.username}?
            </h3>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              You won&apos;t see posts, comments, stories, or messages from @
              {targetUser.username}. You can unblock them anytime in People
              &rarr; Blocked.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmBlock(false)}
                className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={working}
                onClick={() => void handleConfirmBlock()}
                className="min-h-[38px] rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white cursor-pointer"
              >
                {working ? 'Blocking…' : `Block @${targetUser.username}`}
              </button>
            </div>
          </div>
        )}

        {/* Mode 3: Full Profile Sheet (`All / Media / Private` Post Tabs) */}
        {viewMode === 'profile' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5 text-xs">
              <span>
                <strong className="text-[var(--text)]">
                  {authorPublicPosts.length}
                </strong>{' '}
                <span className="text-[var(--text-muted)]">public posts</span>
              </span>
              <span>
                <strong className="text-[var(--text)]">
                  {targetUser.interests.length}
                </strong>{' '}
                <span className="text-[var(--text-muted)]">interests</span>
              </span>
              <button
                type="button"
                onClick={() => setViewMode('actions')}
                className="font-bold text-[var(--accent-text)] hover:underline cursor-pointer"
              >
                &larr; Actions
              </button>
            </div>

            {/* Optional Public Social Handles */}
            {(targetUser.socials?.instagram ||
              targetUser.socials?.linkedin ||
              targetUser.socials?.reddit) && (
              <div className="flex flex-wrap gap-2 text-xs">
                {targetUser.socials.instagram && (
                  <span className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-semibold text-[var(--text)]">
                    IG: @{targetUser.socials.instagram}
                  </span>
                )}
                {targetUser.socials.linkedin && (
                  <span className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-semibold text-[var(--text)]">
                    LinkedIn: {targetUser.socials.linkedin}
                  </span>
                )}
                {targetUser.socials.reddit && (
                  <span className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-semibold text-[var(--text)]">
                    Reddit: u/{targetUser.socials.reddit}
                  </span>
                )}
              </div>
            )}

            {/* All / Media / Private Tabs */}
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1">
              <button
                type="button"
                onClick={() => setProfileTab('all')}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  profileTab === 'all'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <Grid className="h-3.5 w-3.5" />
                <span>All ({authorPublicPosts.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setProfileTab('media')}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  profileTab === 'media'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>Media ({authorMediaPosts.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setProfileTab('private')}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  profileTab === 'private'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Private</span>
              </button>
            </div>

            {profileTab === 'private' && !canSeePrivatePosts ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-6 text-center space-y-2">
                <Lock className="mx-auto h-6 w-6 text-[var(--text-muted)]" />
                <p className="text-sm font-bold">Friends-Only Posts</p>
                <p className="text-xs text-[var(--text-muted)]">
                  Become Friends with @{targetUser.username} to see their
                  private circle posts.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {(profileTab === 'all'
                  ? authorPublicPosts
                  : profileTab === 'media'
                    ? authorMediaPosts
                    : authorPrivatePosts
                ).map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span className="font-bold uppercase tracking-wide text-[var(--accent-text)]">
                        {p.post_type}
                      </span>
                      <span>{formatRelativeTime(p.created_at, nowMs)}</span>
                    </div>
                    {p.content && (
                      <p className="text-xs leading-relaxed text-[var(--text)]">
                        {p.content}
                      </p>
                    )}
                    {p.media_url &&
                      (p.post_type === 'image' || p.post_type === 'gif') && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.media_url}
                          alt="Post media"
                          className="max-h-48 w-full rounded-lg object-cover"
                        />
                      )}
                  </div>
                ))}

                {(profileTab === 'all'
                  ? authorPublicPosts
                  : profileTab === 'media'
                    ? authorMediaPosts
                    : authorPrivatePosts
                ).length === 0 && (
                  <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                    No posts in this tab yet.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
