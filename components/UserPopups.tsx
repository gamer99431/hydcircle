'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Grid,
  Image as ImageIcon,
  Lock,
  MessageCircle,
  Share2,
  ShieldBan,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import FollowListModal, {
  FollowActionButton,
} from '@/components/FollowListModal';
import UserAvatar from '@/components/UserAvatar';
import { INTERESTS, PRESENCE_OPTIONS } from '@/lib/constants';
import { formatRelativeTime } from '@/lib/feed-utils';
import {
  deriveFollowSets,
  getFollowPair,
  isProfileLockedForViewer,
} from '@/lib/follows';
import { getRoleMeta, isStaffRole } from '@/lib/rbac';
import { supabase } from '@/lib/supabase';
import { useAppBackLayer } from '@/lib/use-app-history';
import type {
  Follow,
  Post,
  ProfileCounts,
  PublicProfile,
} from '@/lib/types';

interface UserPopupsProps {
  targetUser: PublicProfile | null;
  currentUserId: string;
  posts: Post[];
  follows: Follow[];
  profilesById: Record<string, PublicProfile>;
  blockedIds?: ReadonlySet<string>;
  nowMs: number;
  isLocalPreview?: boolean;
  onClose: () => void;
  onFollowUpserted: (follow: Follow) => void;
  onFollowRemoved: (followId: string) => void;
  onSelectPopupUser?: (userId: string) => void;
  onMessageUser: (userId: string) => void;
  onUserBlocked: (userId: string, username: string) => void;
  onOpenOwnProfileTab: () => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function UserPopups({
  targetUser,
  currentUserId,
  posts,
  follows,
  profilesById,
  blockedIds,
  nowMs,
  isLocalPreview = false,
  onClose,
  onFollowUpserted,
  onFollowRemoved,
  onSelectPopupUser,
  onMessageUser,
  onUserBlocked,
  onOpenOwnProfileTab,
  onNotify,
}: UserPopupsProps) {
  const [history, setHistory] = useState<Post[] | null>(null);
  const [remoteCounts, setRemoteCounts] = useState<ProfileCounts | null>(null);
  const [listModalMode, setListModalMode] = useState<
    'followers' | 'following' | null
  >(null);
  const [pfpLightbox, setPfpLightbox] = useState(false);
  const [profileTab, setProfileTab] = useState<'all' | 'media' | 'private'>(
    'all'
  );
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [working, setWorking] = useState(false);

  useAppBackLayer({
    kind: 'user-popup',
    active: Boolean(targetUser),
    onClose,
  });
  useAppBackLayer({
    kind: 'user-popup-block',
    active: Boolean(
      targetUser && confirmBlock && targetUser.id !== currentUserId
    ),
    onClose: () => setConfirmBlock(false),
  });
  useAppBackLayer({
    kind: 'user-popup-pfp',
    active: pfpLightbox,
    onClose: () => setPfpLightbox(false),
  });

  const emptyBlocked = useMemo(() => new Set<string>(), []);
  const activeBlockedSet = blockedIds ?? emptyBlocked;

  const { acceptedFollowingIds, acceptedFollowerIds } = useMemo(
    () => deriveFollowSets(follows, currentUserId, activeBlockedSet),
    [activeBlockedSet, currentUserId, follows]
  );

  const targetId = targetUser?.id;
  const isSelf = Boolean(targetUser && targetUser.id === currentUserId);
  const isLockedPrivate = useMemo(() => {
    if (!targetUser) return false;
    return isProfileLockedForViewer({
      targetUser,
      viewerId: currentUserId,
      acceptedFollowingIds,
    });
  }, [acceptedFollowingIds, currentUserId, targetUser]);

  const canSeePrivatePosts = Boolean(
    targetUser && (isSelf || acceptedFollowingIds.has(targetUser.id))
  );

  useEffect(() => {
    if (!targetId || isLocalPreview) return;
    const controller = new AbortController();

    void supabase
      .rpc('get_profile_counts', { target_uid: targetId })
      .abortSignal(controller.signal)
      .then(({ data }) => {
        if (controller.signal.aborted || !data) return;
        const row = Array.isArray(data) ? data[0] : data;
        if (row) {
          setRemoteCounts({
            posts_count: Number(row.posts_count ?? 0),
            followers_count: Number(row.followers_count ?? 0),
            following_count: Number(row.following_count ?? 0),
          });
        }
      });

    if (!isLockedPrivate) {
      void Promise.all([
        supabase
          .rpc('profile_public_posts', { author: targetId })
          .abortSignal(controller.signal),
        supabase
          .from('posts')
          .select('*')
          .eq('author_id', targetId)
          .eq('visibility', 'private')
          .order('created_at', { ascending: false })
          .limit(120)
          .abortSignal(controller.signal),
      ]).then(([publicPosts, followerPosts]) => {
        if (
          !controller.signal.aborted &&
          publicPosts.data &&
          followerPosts.data
        ) {
          const deduped = [
            ...new Map(
              [...publicPosts.data, ...followerPosts.data].map((item) => [
                item.id,
                item as Post,
              ])
            ).values(),
          ];
          setHistory(deduped);
        }
      });
    }

    return () => controller.abort();
  }, [isLocalPreview, isLockedPrivate, targetId]);

  useEffect(() => {
    if (!targetUser || listModalMode) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [listModalMode, onClose, targetUser]);

  const followPair = useMemo(() => {
    if (!targetUser) return { outgoing: null, incoming: null };
    return getFollowPair(follows, currentUserId, targetUser.id);
  }, [currentUserId, follows, targetUser]);

  const localCounts = useMemo<ProfileCounts>(() => {
    if (!targetUser) {
      return { posts_count: 0, followers_count: 0, following_count: 0 };
    }
    const sourcePosts = history ?? posts;
    const postsCount = sourcePosts.filter(
      (p) =>
        p.author_id === targetUser.id &&
        (p.visibility === 'public' || canSeePrivatePosts)
    ).length;
    const followersCount = follows.filter(
      (f) => f.following_id === targetUser.id && f.status === 'accepted'
    ).length;
    const followingCount = follows.filter(
      (f) => f.follower_id === targetUser.id && f.status === 'accepted'
    ).length;
    return {
      posts_count: postsCount,
      followers_count: followersCount,
      following_count: followingCount,
    };
  }, [canSeePrivatePosts, follows, history, posts, targetUser]);

  if (!targetUser) return null;

  const displayCounts =
    !isLocalPreview && !isSelf && remoteCounts ? remoteCounts : localCounts;

  const incomingPendingRequest =
    followPair.incoming?.status === 'pending' ? followPair.incoming : null;
  const followsViewer = acceptedFollowerIds.has(targetUser.id);
  const viewerFollowsTarget = acceptedFollowingIds.has(targetUser.id);

  const authorPosts = history ?? posts;
  const authorPublicPosts = isLockedPrivate
    ? []
    : authorPosts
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
    ? authorPosts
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

  async function handleRespondIncomingRequest(action: 'confirm' | 'delete') {
    if (!incomingPendingRequest || !targetUser) return;
    setWorking(true);

    if (action === 'delete') {
      if (!isLocalPreview) {
        const { error } = await supabase
          .from('follows')
          .delete()
          .eq('id', incomingPendingRequest.id);
        if (error) {
          setWorking(false);
          onNotify(error.message, 'error');
          return;
        }
      }
      setWorking(false);
      onFollowRemoved(incomingPendingRequest.id);
      onNotify(
        `Removed follow request from @${targetUser.username}.`,
        'info'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    if (isLocalPreview) {
      onFollowUpserted({
        ...incomingPendingRequest,
        status: 'accepted',
        updated_at: nowIso,
      });
      setWorking(false);
      onNotify(`@${targetUser.username} now follows you.`, 'success');
      return;
    }

    const { data, error } = await supabase
      .from('follows')
      .update({ status: 'accepted' })
      .eq('id', incomingPendingRequest.id)
      .select('*')
      .single();
    setWorking(false);

    if (error || !data) {
      onNotify(error?.message || 'Could not confirm follow request.', 'error');
      return;
    }

    onFollowUpserted(data as Follow);
    onNotify(`@${targetUser.username} now follows you.`, 'success');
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
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`@${targetUser.username} profile`}
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-xs"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl space-y-4"
        >
          {/* Member Profile Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <button
                type="button"
                onClick={() => setPfpLightbox((prev) => !prev)}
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
                  {targetUser.is_private && (
                    <Lock
                      aria-label="Private account"
                      className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                    />
                  )}
                  {roleMeta && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${roleMeta.badgeClass}`}
                    >
                      <span>{roleMeta.emoji}</span>
                      <span>{roleMeta.label}</span>
                    </span>
                  )}
                  {!isSelf && followsViewer && (
                    <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-muted)]">
                      {viewerFollowsTarget ? 'Mutuals' : 'Follows you'}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  {targetUser.presence === 'online'
                    ? 'Active now'
                    : presenceOpt.label}
                  {isSelf ? ' · Your profile' : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              aria-label="Close user profile"
              onClick={onClose}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Instagram 3-Column Counters: Posts · Followers · Following */}
          {!pfpLightbox && (
            <div className="grid grid-cols-3 divide-x divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/65 py-2.5 text-center">
              <div className="flex flex-col items-center px-2">
                <span className="text-sm sm:text-base font-extrabold text-[var(--text)]">
                  {displayCounts.posts_count}
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  posts
                </span>
              </div>

              <button
                type="button"
                disabled={isLockedPrivate}
                onClick={() => {
                  if (!isLockedPrivate) setListModalMode('followers');
                }}
                className={`flex flex-col items-center px-2 transition ${
                  isLockedPrivate
                    ? 'cursor-default opacity-80'
                    : 'hover:opacity-80 cursor-pointer'
                }`}
              >
                <span className="text-sm sm:text-base font-extrabold text-[var(--text)]">
                  {displayCounts.followers_count}
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  followers
                </span>
              </button>

              <button
                type="button"
                disabled={isLockedPrivate}
                onClick={() => {
                  if (!isLockedPrivate) setListModalMode('following');
                }}
                className={`flex flex-col items-center px-2 transition ${
                  isLockedPrivate
                    ? 'cursor-default opacity-80'
                    : 'hover:opacity-80 cursor-pointer'
                }`}
              >
                <span className="text-sm sm:text-base font-extrabold text-[var(--text)]">
                  {displayCounts.following_count}
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  following
                </span>
              </button>
            </div>
          )}

          {/* Incoming Follow Request Banner when targetUser requested currentUserId */}
          {!pfpLightbox && !confirmBlock && incomingPendingRequest && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5">
              <span className="text-xs font-semibold text-[var(--text)]">
                <strong>@{targetUser.username}</strong> requested to follow you
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={working}
                  onClick={() => void handleRespondIncomingRequest('confirm')}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[var(--accent)] px-3 text-xs font-extrabold text-[var(--accent-contrast)] cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Confirm</span>
                </button>
                <button
                  type="button"
                  disabled={working}
                  onClick={() => void handleRespondIncomingRequest('delete')}
                  className="inline-flex min-h-[32px] items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          )}

          {/* Enlarged PFP Lightbox */}
          {pfpLightbox && (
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
                onClick={() => setPfpLightbox(false)}
                className="inline-flex min-h-[38px] items-center rounded-xl bg-[var(--accent)] px-4 text-xs font-bold text-[var(--accent-contrast)] cursor-pointer"
              >
                Back to Profile
              </button>
            </div>
          )}

          {/* Primary Action Row: Follow/Follow Back/Requested/Following + Message + Share + Block */}
          {!pfpLightbox && !confirmBlock && (
            <div className="flex flex-wrap items-center gap-2">
              {isSelf ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenOwnProfileTab();
                  }}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-xs font-bold text-[var(--accent-contrast)] cursor-pointer"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>Edit My Profile</span>
                </button>
              ) : (
                <>
                  <FollowActionButton
                    currentUserId={currentUserId}
                    targetUser={targetUser}
                    follows={follows}
                    isLocalPreview={isLocalPreview}
                    size="md"
                    fullWidth
                    onFollowUpserted={(row) => {
                      onFollowUpserted(row);
                      if (row.status === 'accepted') {
                        setRemoteCounts((prev) =>
                          prev
                            ? {
                                ...prev,
                                followers_count: prev.followers_count + 1,
                              }
                            : prev
                        );
                      }
                    }}
                    onFollowRemoved={(id) => {
                      const wasAccepted =
                        followPair.outgoing?.id === id &&
                        followPair.outgoing.status === 'accepted';
                      onFollowRemoved(id);
                      if (wasAccepted) {
                        setRemoteCounts((prev) =>
                          prev
                            ? {
                                ...prev,
                                followers_count: Math.max(
                                  0,
                                  prev.followers_count - 1
                                ),
                              }
                            : prev
                        );
                      }
                    }}
                    onNotify={onNotify}
                  />

                  <button
                    type="button"
                    onClick={() => {
                      const uid = targetUser.id;
                      onClose();
                      onMessageUser(uid);
                    }}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Message</span>
                  </button>
                </>
              )}

              <button
                type="button"
                aria-label="Share profile"
                title="Share Profile"
                onClick={() => void handleShareProfile()}
                className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
              >
                <Share2 className="h-4 w-4" />
              </button>

              {!isSelf && (
                <button
                  type="button"
                  aria-label="Block user"
                  title="Block User"
                  onClick={() => setConfirmBlock(true)}
                  className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-[var(--danger)] hover:bg-rose-500/15 cursor-pointer"
                >
                  <ShieldBan className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          {/* In-Popup Block Confirmation */}
          {confirmBlock && !isSelf && (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-[var(--text)]">
                Block @{targetUser.username}?
              </h3>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Blocking removes follows in both directions and hides posts,
                stories, comments, and messages from @{targetUser.username}.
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

          {/* About, Circles & Recent Activity / Private Lock Gate */}
          {!pfpLightbox && !confirmBlock && (
            <div className="space-y-4">
              {(targetUser.bio || targetUser.status_text) && (
                <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/65 p-3.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                    About
                  </p>
                  {targetUser.bio && (
                    <p className="text-xs sm:text-sm leading-relaxed text-[var(--text)]">
                      {targetUser.bio}
                    </p>
                  )}
                  {targetUser.status_text && (
                    <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent-text)]">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span>Up for it today: {targetUser.status_text}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Circles / Interests */}
              {targetUser.interests.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                    Circles
                  </p>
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
                </div>
              )}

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

              {/* Instagram Private Account Lock Gate vs Recent Activity */}
              {isLockedPrivate ? (
                <div
                  data-testid="private-account-lock-card"
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-7 text-center space-y-2.5"
                >
                  <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]">
                    <Lock className="h-5 w-5 text-[var(--text)]" />
                  </div>
                  <p className="text-sm font-extrabold text-[var(--text)]">
                    This account is private
                  </p>
                  <p className="mx-auto max-w-xs text-xs leading-relaxed text-[var(--text-muted)]">
                    Follow @{targetUser.username} to see their posts and 24h
                    stories.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                    Recent Activity
                  </p>

                  <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1">
                    <button
                      type="button"
                      onClick={() => setProfileTab('all')}
                      className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold cursor-pointer ${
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
                      className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold cursor-pointer ${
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
                      className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        profileTab === 'private'
                          ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>Following</span>
                    </button>
                  </div>

                  {profileTab === 'private' && !canSeePrivatePosts ? (
                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-6 text-center space-y-2">
                      <Lock className="mx-auto h-6 w-6 text-[var(--text-muted)]" />
                      <p className="text-sm font-bold">Followers-Only Posts</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        Follow @{targetUser.username} to see posts shared with
                        their followers.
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
                            <span>
                              {formatRelativeTime(p.created_at, nowMs)}
                            </span>
                          </div>
                          {p.content && (
                            <p className="text-xs leading-relaxed text-[var(--text)]">
                              {p.content}
                            </p>
                          )}
                          {p.media_url &&
                            (p.post_type === 'image' ||
                              p.post_type === 'gif') && (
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
          )}
        </div>
      </div>

      {listModalMode && !isLockedPrivate && (
        <FollowListModal
          mode={listModalMode}
          targetUser={targetUser}
          currentUserId={currentUserId}
          follows={follows}
          profilesById={profilesById}
          blockedIds={activeBlockedSet}
          isLocalPreview={isLocalPreview}
          onClose={() => setListModalMode(null)}
          onFollowUpserted={onFollowUpserted}
          onFollowRemoved={onFollowRemoved}
          onOpenUserPopup={(uid) => {
            setListModalMode(null);
            if (onSelectPopupUser) {
              onSelectPopupUser(uid);
            }
          }}
          onNotify={onNotify}
        />
      )}
    </>
  );
}
