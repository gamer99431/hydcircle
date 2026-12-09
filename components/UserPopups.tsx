'use client';

import { useState } from 'react';
import {
  X,
  Eye,
  User,
  Share2,
  UserPlus,
  Ban,
  Lock,
  MessageCircle,
  Check,
  Flag,
} from 'lucide-react';
import type { Post, Profile } from '@/lib/types';
import { REPORT_REASONS, getInterestMeta } from '@/lib/constants';
import { Avatar } from './Avatar';

/* ============================================================
   1. Username Click Pop-up (View PFP, View Profile, Share, Friend, Block)
   ============================================================ */
interface UserActionPopupProps {
  profile: Profile;
  currentUserId: string;
  isFriend: boolean;
  isPendingOut: boolean;
  onClose: () => void;
  onViewPfp: () => void;
  onViewProfile: () => void;
  onSendFriendRequest: () => Promise<void>;
  onMessage: () => void;
  onBlock: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function UserActionPopup({
  profile,
  currentUserId,
  isFriend,
  isPendingOut,
  onClose,
  onViewPfp,
  onViewProfile,
  onSendFriendRequest,
  onMessage,
  onBlock,
  onToast,
}: UserActionPopupProps) {
  const isMe = profile.id === currentUserId;

  function handleShare() {
    const shareUrl = `${window.location.origin}/?user=${encodeURIComponent(profile.username)}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    onToast(`Copied @${profile.username}'s profile link!`);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xs max-h-[90dvh] overflow-y-auto bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 shadow-2xl space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar profile={profile} size="md" showPresence />
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">@{profile.username}</p>
              <p className="text-[11px] text-[var(--hc-muted)] capitalize">
                {profile.presence || 'offline'}
                {isFriend ? ' • Friends' : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[var(--hc-surface-2)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {profile.status_today && (
          <p className="text-xs px-2.5 py-1.5 rounded-xl bg-[var(--hc-accent-soft)] text-[var(--hc-accent)]">
            ✨ {profile.status_today}
          </p>
        )}

        <div className="space-y-1.5">
          <PopupBtn
            icon={<Eye className="w-4 h-4" />}
            label="View PFP"
            onClick={onViewPfp}
          />
          <PopupBtn
            icon={<User className="w-4 h-4" />}
            label="View Profile"
            onClick={onViewProfile}
          />
          <PopupBtn
            icon={<Share2 className="w-4 h-4" />}
            label="Share Profile"
            onClick={handleShare}
          />
          {!isMe && (
            <>
              <PopupBtn
                icon={<MessageCircle className="w-4 h-4" />}
                label="Message"
                onClick={() => {
                  onClose();
                  onMessage();
                }}
              />
              {!isFriend && !isPendingOut && (
                <PopupBtn
                  icon={<UserPlus className="w-4 h-4" />}
                  label="Send Friend Request"
                  accent
                  onClick={async () => {
                    await onSendFriendRequest();
                    onClose();
                  }}
                />
              )}
              {isPendingOut && (
                <div className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] text-xs text-[var(--hc-muted)]">
                  <Check className="w-4 h-4" /> Friend Request Sent
                </div>
              )}
              <PopupBtn
                icon={<Ban className="w-4 h-4" />}
                label="Block User"
                danger
                onClick={async () => {
                  await onBlock();
                  onClose();
                }}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function PopupBtn({
  icon,
  label,
  accent,
  danger,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  accent?: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
        danger
          ? 'text-rose-500 hover:bg-rose-500/10'
          : accent
            ? 'bg-[var(--hc-accent)] text-white hover:opacity-90'
            : 'bg-[var(--hc-surface-2)] hover:border-[var(--hc-accent)] border border-transparent text-[var(--hc-text)]'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

/* ============================================================
   2. Full-Size PFP Lightbox
   ============================================================ */
export function PfpLightbox({
  profile,
  onClose,
}: {
  profile: Profile;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex flex-col items-center gap-3"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute -top-12 right-0 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
        <div className="w-64 h-64 sm:w-80 sm:h-80 rounded-3xl overflow-hidden bg-[var(--hc-accent-soft)] border-2 border-white/20 flex items-center justify-center text-8xl shadow-2xl">
          {profile.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.avatar_url}
              alt={`@${profile.username}`}
              className="w-full h-full object-cover"
            />
          ) : (
            <span>{profile.avatar_emoji || '🦊'}</span>
          )}
        </div>
        <p className="text-white text-sm font-bold">@{profile.username}</p>
      </div>
    </div>
  );
}

/* ============================================================
   3. User Profile Timeline Modal (All Posts | Media & Cards | Private)
   ============================================================ */
export function UserProfileModal({
  profile,
  currentUserId,
  isFriend,
  posts,
  onClose,
  onSendFriendRequest,
  onMessage,
  renderPost,
}: {
  profile: Profile;
  currentUserId: string;
  isFriend: boolean;
  posts: Post[];
  onClose: () => void;
  onSendFriendRequest: () => Promise<void>;
  onMessage: () => void;
  renderPost: (post: Post) => React.ReactNode;
}) {
  const [tab, setTab] = useState<'all' | 'media' | 'private'>('all');
  const isMe = profile.id === currentUserId;
  const canSeePrivate = isMe || isFriend;
  const canSeePublic =
    isMe || isFriend || profile.account_privacy !== 'private';

  const userPosts = posts.filter((p) => p.author_id === profile.id);
  const publicPosts = userPosts.filter((p) => p.visibility === 'public');
  const privatePosts = userPosts.filter((p) => p.visibility === 'private');
  const mediaPosts = userPosts.filter(
    (p) =>
      (p.visibility === 'public' || canSeePrivate) &&
      Array.isArray(p.attachments) &&
      p.attachments.length > 0
  );

  const visibleList =
    tab === 'all'
      ? canSeePublic
        ? publicPosts
        : []
      : tab === 'media'
        ? canSeePublic
          ? mediaPosts
          : []
        : canSeePrivate
          ? privatePosts
          : [];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto bg-[var(--hc-bg)] border border-[var(--hc-border)] rounded-3xl shadow-2xl"
      >
        <div className="sticky top-0 z-10 bg-[var(--hc-surface)] border-b border-[var(--hc-border)] px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold">@{profile.username}</span>
            {profile.account_privacy === 'private' && (
              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 font-semibold">
                <Lock className="w-2.5 h-2.5" /> Private Account
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[var(--hc-surface-2)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Header Card */}
          <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <Avatar profile={profile} size="lg" showPresence />
                <div>
                  <h3 className="text-base font-bold">@{profile.username}</h3>
                  <p className="text-xs text-[var(--hc-muted)] capitalize">
                    {profile.presence || 'offline'}
                    {isFriend ? ' • Friends' : ''}
                  </p>
                  {profile.status_today && (
                    <p className="text-xs text-[var(--hc-accent)] font-medium mt-1">
                      ✨ {profile.status_today}
                    </p>
                  )}
                </div>
              </div>

              {!isMe && (
                <div className="flex items-center gap-2">
                  {!isFriend && (
                    <button
                      type="button"
                      onClick={onSendFriendRequest}
                      className="px-3 py-1.5 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold cursor-pointer"
                    >
                      Add Friend
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onMessage();
                    }}
                    className="px-3 py-1.5 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-xs font-semibold cursor-pointer"
                  >
                    Message
                  </button>
                </div>
              )}
            </div>

            {profile.bio && <p className="text-xs leading-relaxed">{profile.bio}</p>}

            <div className="flex flex-wrap gap-1.5">
              {(profile.interests ?? []).map((id) => {
                const m = getInterestMeta(id);
                return (
                  <span
                    key={id}
                    className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--hc-surface-2)] border border-[var(--hc-border)]"
                  >
                    {m.emoji} {m.label}
                  </span>
                );
              })}
            </div>

            {/* Linked Socials */}
            {profile.socials &&
              (profile.socials.instagram ||
                profile.socials.linkedin ||
                profile.socials.reddit ||
                profile.socials.facebook) && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--hc-border)] text-[11px]">
                  {profile.socials.instagram && (
                    <span className="px-2 py-0.5 rounded-lg bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
                      IG: {profile.socials.instagram}
                    </span>
                  )}
                  {profile.socials.linkedin && (
                    <span className="px-2 py-0.5 rounded-lg bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
                      LinkedIn: {profile.socials.linkedin}
                    </span>
                  )}
                  {profile.socials.reddit && (
                    <span className="px-2 py-0.5 rounded-lg bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
                      Reddit: {profile.socials.reddit}
                    </span>
                  )}
                  {profile.socials.facebook && (
                    <span className="px-2 py-0.5 rounded-lg bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
                      FB: {profile.socials.facebook}
                    </span>
                  )}
                </div>
              )}
          </div>

          {/* Profile Tabs */}
          <div className="flex flex-wrap gap-1 rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                tab === 'all'
                  ? 'bg-[var(--hc-accent)] text-white'
                  : 'text-[var(--hc-muted)]'
              }`}
            >
              All Posts ({publicPosts.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('media')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                tab === 'media'
                  ? 'bg-[var(--hc-accent)] text-white'
                  : 'text-[var(--hc-muted)]'
              }`}
            >
              Media &amp; Cards ({mediaPosts.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('private')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg cursor-pointer ${
                tab === 'private'
                  ? 'bg-[var(--hc-accent)] text-white'
                  : 'text-[var(--hc-muted)]'
              }`}
            >
              <Lock className="w-3 h-3" /> Private
            </button>
          </div>

          {/* Tab Content or Lock Card */}
          {(tab === 'private' && !canSeePrivate) ||
          (tab !== 'private' && !canSeePublic) ? (
            <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-8 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold">Friends-Only Content</h4>
              <p className="text-xs text-[var(--hc-muted)] max-w-xs mx-auto">
                Become Friends with @{profile.username} to view their private posts.
              </p>
              {!isMe && !isFriend && (
                <button
                  type="button"
                  onClick={onSendFriendRequest}
                  className="mt-2 px-4 py-2 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold cursor-pointer"
                >
                  Send Friend Request
                </button>
              )}
            </div>
          ) : visibleList.length === 0 ? (
            <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-8 text-center text-xs text-[var(--hc-muted)]">
              Nothing posted here yet.
            </div>
          ) : (
            <div className="space-y-3">{visibleList.map(renderPost)}</div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   4. Report Post Modal
   ============================================================ */
export function ReportPostModal({
  post,
  onClose,
  onSubmit,
}: {
  post: Post;
  onClose: () => void;
  onSubmit: (postId: string, reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [submitting, setSubmitting] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSubmitting(true);
          await onSubmit(post.id, reason);
          setSubmitting(false);
          onClose();
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm max-h-[90dvh] overflow-y-auto bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold flex items-center gap-1.5 text-rose-500">
            <Flag className="w-4 h-4" /> Report Post
          </h3>
          <button type="button" onClick={onClose} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-[var(--hc-muted)]">
          Reporting this post immediately hides it from your feed.
        </p>
        <div className="space-y-1.5">
          {REPORT_REASONS.map((r) => (
            <label
              key={r}
              className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer ${
                reason === r
                  ? 'border-[var(--hc-accent)] bg-[var(--hc-accent-soft)]'
                  : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)]'
              }`}
            >
              <input
                type="radio"
                name="reportReason"
                checked={reason === r}
                onChange={() => setReason(r)}
              />
              <span>{r}</span>
            </label>
          ))}
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
        >
          {submitting ? 'Submitting...' : 'Submit Report & Hide Post'}
        </button>
      </form>
    </div>
  );
}
