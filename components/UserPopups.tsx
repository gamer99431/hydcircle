'use client';

import { Motion } from '@/components/Motion';

import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Lock,
  MessageCircle,
  Share2,
  ShieldBan,
  X,
} from 'lucide-react';
import FollowListModal, {
  FollowActionButton,
} from '@/components/FollowListModal';
import UserAvatar from '@/components/UserAvatar';
import { mergePosts } from '@/lib/feed-utils';
import {
  loadProfileHistory, ProfileFeed, ProfileHeader, profileOledTheme, ShareProfile, useProfileCounts,
} from '@/features/profile-and-posts';
import {
  deriveFollowSets,
  getFollowPair,
  isProfileLockedForViewer,
} from '@/lib/follows';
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
  onSelectCircle: (id: string) => void;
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
  onSelectCircle,
  onNotify,
}: UserPopupsProps) {
  const [history, setHistory] = useState<Post[] | null>(null);
  const [listModalMode, setListModalMode] = useState<
    'followers' | 'following' | null
  >(null);
  const [pfpLightbox, setPfpLightbox] = useState(false);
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

  const { acceptedFollowingIds } = useMemo(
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

    if (!isLockedPrivate) {
      void Promise.all([
        loadProfileHistory(targetId, false, controller.signal),
        canSeePrivatePosts ? loadProfileHistory(targetId, true, controller.signal) : { data: [] },
      ]).then(([publicPosts, followerPosts]) => {
        if (
          !controller.signal.aborted &&
          publicPosts.data &&
          followerPosts.data
        ) {
          setHistory([...publicPosts.data, ...followerPosts.data]);
        }
      });
    }

    return () => controller.abort();
  }, [isLocalPreview, isLockedPrivate, targetId, canSeePrivatePosts]);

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

  const authorPosts = useMemo(() => mergePosts(
    history ?? [],
    posts.filter((post) => post.author_id === targetId)
  ), [history, posts, targetId]);

  const localCounts = useMemo<ProfileCounts>(() => {
    if (!targetUser) {
      return { posts_count: 0, followers_count: 0, following_count: 0 };
    }
    const postsCount = authorPosts.filter(
      (p) => p.visibility === 'public' || canSeePrivatePosts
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
  }, [authorPosts, canSeePrivatePosts, follows, targetUser]);

  const displayCounts = useProfileCounts(targetId ?? '', isLocalPreview || !targetId, localCounts);
  if (!targetUser) return null;

  const incomingPendingRequest =
    followPair.incoming?.status === 'pending' ? followPair.incoming : null;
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
          style={profileOledTheme}
          className="max-h-[90dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-white/10 bg-black p-4 text-white shadow-2xl"
        >
          <ProfileHeader profile={targetUser} postCount={displayCounts.posts_count}
            followerCount={displayCounts.followers_count} followingCount={displayCounts.following_count}
            onAvatar={() => setPfpLightbox(prev => !prev)}
            onOpenList={isLockedPrivate ? undefined : setListModalMode}
            trailing={
              <button type="button" aria-label="Close user profile" onClick={onClose}
                className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-white/10">
                <X size={18} />
              </button>
            }
          />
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
          <Motion kind="modal">{pfpLightbox && (
            <div className="cc-panel space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-5 text-center">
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
          )}</Motion>

          {/* Primary Action Row: Follow/Follow Back/Requested/Following + Message + Share + Block */}
          {!pfpLightbox && !confirmBlock && (
            <div className="flex flex-wrap items-center gap-2">
              <FollowActionButton
                currentUserId={currentUserId}
                targetUser={targetUser}
                follows={follows}
                isLocalPreview={isLocalPreview}
                size="md"
                fullWidth
                onFollowUpserted={onFollowUpserted}
                onFollowRemoved={onFollowRemoved}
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
              <ShareProfile username={targetUser.username}
                className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
              >
                <Share2 className="h-4 w-4" />
              </ShareProfile>

              <button
                type="button"
                aria-label="Block user"
                title="Block User"
                onClick={() => setConfirmBlock(true)}
                className="grid size-[42px] shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-white/80 hover:bg-white/10"
              >
                <ShieldBan className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* In-Popup Block Confirmation */}
          <Motion kind="modal">{confirmBlock && !isSelf && (
            <div className="cc-panel space-y-3 rounded-2xl border border-white/15 bg-white/5 p-4">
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
                  className="min-h-[38px] rounded-xl bg-white px-3.5 text-xs font-bold text-black cursor-pointer"
                >
                  {working ? 'Blocking…' : `Block @${targetUser.username}`}
                </button>
              </div>
            </div>
          )}</Motion>

          {/* Keep private history behind the existing follow gate. */}
          {!pfpLightbox && !confirmBlock && (
            <div className="space-y-4">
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
                <div className="-mx-4">
                  <ProfileFeed author={targetUser} currentUserId={currentUserId}
                    posts={authorPosts.filter(post => post.visibility === 'public' || canSeePrivatePosts)}
                    nowMs={nowMs} profilesById={profilesById} onSelectPerson={onSelectPopupUser}
                    onSelectCircle={onSelectCircle} />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <Motion kind="screen">{listModalMode && !isLockedPrivate && (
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
      )}</Motion>
    </>
  );
}
