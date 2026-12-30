'use client';

import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCheck,
  CornerDownRight,
  Heart,
  Loader2,
  MessageCircle,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { DirectMessageNavIcon } from '@/components/circles/CircleCategoryMeta';
import UserAvatar from '@/components/UserAvatar';
import { replyTarget } from '@/lib/comments';
import { formatRelativeTime } from '@/lib/feed-utils';
import { groupNotificationsByRecency } from '@/lib/notifications-utils';
import { normalizePostMediaItems } from '@/lib/post-media';
import { supabase } from '@/lib/supabase';
import { useIsPresent } from '@/lib/use-animated-presence';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import type { CommentActions } from '@/lib/use-feed-comments';
import type {
  AppNotification,
  Comment,
  Follow,
  NotificationKind,
  Post,
  PublicProfile,
  Story,
} from '@/lib/types';

interface NotificationsPageProps {
  open: boolean;
  currentUserId: string;
  cityName: string;
  cityOnlineCount: number;
  notifications: readonly AppNotification[];
  incomingFollowRequests: readonly Follow[];
  posts: readonly Post[];
  stories: readonly Story[];
  comments: readonly Comment[];
  profilesById: Record<string, PublicProfile>;
  blockedIds: ReadonlySet<string>;
  nowMs: number;
  isLocalPreview?: boolean;
  commentActions: CommentActions;
  onClose: () => void;
  onOpenNotification: (notif: AppNotification) => void;
  onMarkAllRead: () => void;
  onFollowUpserted: (follow: Follow) => void;
  onFollowRemoved: (followId: string) => void;
  onOpenUserPopup: (userId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

function NotificationKindBadge({ kind }: { kind: NotificationKind }) {
  if (kind === 'post_like' || kind === 'comment_like' || kind === 'story_like') {
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#EF4444] text-white shadow-xs">
        <Heart className="h-2.5 w-2.5 fill-current" />
      </span>
    );
  }
  if (
    kind === 'post_comment' ||
    kind === 'comment_reply' ||
    kind === 'story_reply'
  ) {
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#2563EB] text-white shadow-xs">
        <MessageCircle className="h-2.5 w-2.5 fill-current" />
      </span>
    );
  }
  if (kind === 'circle_join_request' || kind === 'circle_join_approved') {
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--text)] text-[var(--bg)] shadow-xs">
        <Users className="h-2.5 w-2.5" />
      </span>
    );
  }
  return (
    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-black shadow-xs">
      <UserPlus className="h-2.5 w-2.5" />
    </span>
  );
}

export default function NotificationsPage({
  open,
  currentUserId,
  cityName,
  cityOnlineCount,
  notifications,
  incomingFollowRequests,
  posts,
  stories,
  comments,
  profilesById,
  blockedIds,
  nowMs,
  isLocalPreview = false,
  commentActions,
  onClose,
  onOpenNotification,
  onMarkAllRead,
  onFollowUpserted,
  onFollowRemoved,
  onOpenUserPopup,
  onNotify,
}: NotificationsPageProps) {
  const present = useIsPresent();
  useBodyScrollLock(open && present);

  const [expandedReplyIds, setExpandedReplyIds] = useState<
    Record<string, boolean>
  >({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReplyId, setSendingReplyId] = useState<string | null>(null);
  const [likedPopKeys, setLikedPopKeys] = useState<Record<string, number>>({});
  const [respondingFollowId, setRespondingFollowId] = useState<string | null>(
    null
  );

  const postsById = useMemo(() => {
    const map: Record<string, Post> = {};
    for (const p of posts) map[p.id] = p;
    return map;
  }, [posts]);

  const storiesById = useMemo(() => {
    const map: Record<string, Story> = {};
    for (const s of stories) map[s.id] = s;
    return map;
  }, [stories]);

  const commentsById = useMemo(() => {
    const map: Record<string, Comment> = {};
    for (const c of comments) map[c.id] = c;
    return map;
  }, [comments]);

  const visibleNotifications = useMemo(
    () =>
      notifications.filter(
        (n) =>
          n.recipient_id === currentUserId &&
          (!n.actor_id || !blockedIds.has(n.actor_id))
      ),
    [blockedIds, currentUserId, notifications]
  );

  const unreadCount = useMemo(
    () => visibleNotifications.filter((n) => !n.read_at).length,
    [visibleNotifications]
  );

  const grouped = useMemo(
    () => groupNotificationsByRecency(visibleNotifications, nowMs),
    [nowMs, visibleNotifications]
  );

  async function handleRespondFollow(
    req: Follow,
    decision: 'confirm' | 'delete'
  ) {
    const senderHandle =
      profilesById[req.follower_id]?.username || 'member';
    setRespondingFollowId(req.id);

    if (decision === 'delete') {
      if (!isLocalPreview) {
        const { error } = await supabase
          .from('follows')
          .delete()
          .eq('id', req.id);
        if (error) {
          setRespondingFollowId(null);
          onNotify(error.message, 'error');
          return;
        }
      }
      setRespondingFollowId(null);
      onFollowRemoved(req.id);
      onNotify(`Removed follow request from @${senderHandle}.`, 'info');
      return;
    }

    const nowIso = new Date().toISOString();
    if (isLocalPreview) {
      onFollowUpserted({
        ...req,
        status: 'accepted',
        updated_at: nowIso,
      });
      setRespondingFollowId(null);
      onNotify(`Confirmed @${senderHandle}!`, 'success');
      return;
    }

    const { data, error } = await supabase
      .from('follows')
      .update({ status: 'accepted' })
      .eq('id', req.id)
      .select('*')
      .single();
    setRespondingFollowId(null);
    if (error || !data) {
      onNotify(error?.message || 'Could not confirm follow request.', 'error');
      return;
    }
    onFollowUpserted(data as Follow);
    onNotify(`Confirmed @${senderHandle}!`, 'success');
  }

  function handleInlineCommentLike(notifId: string, comment: Comment) {
    const alreadyLiked = Boolean(
      comment.comment_reactions?.some(
        (r) => r.user_id === currentUserId && r.emoji === '❤️'
      )
    );
    if (!alreadyLiked) {
      setLikedPopKeys((prev) => ({
        ...prev,
        [notifId]: (prev[notifId] ?? 0) + 1,
      }));
    }
    void commentActions.react(comment, '❤️');
  }

  async function handleInlineCommentReply(
    e: React.FormEvent,
    notif: AppNotification,
    targetComment: Comment | undefined
  ) {
    e.preventDefault();
    const raw = (replyDrafts[notif.id] ?? '').trim();
    if (!raw || sendingReplyId) return;

    const postId = targetComment?.post_id ?? notif.post_id ?? null;
    if (!postId) {
      onNotify('Post for this comment is no longer available.', 'error');
      return;
    }

    const actorHandle =
      (notif.actor_id ? profilesById[notif.actor_id]?.username : undefined) ??
      (targetComment
        ? profilesById[targetComment.author_id]?.username
        : undefined) ??
      'member';

    const parentId = targetComment
      ? replyTarget(targetComment, actorHandle).parentId
      : notif.comment_id ?? null;
    const prefix =
      targetComment && targetComment.parent_comment_id && !raw.startsWith('@')
        ? `@${actorHandle} `
        : '';

    setSendingReplyId(notif.id);
    try {
      await commentActions.save({
        post_id: postId,
        parent_comment_id: parentId,
        content: `${prefix}${raw}`,
        gif_url: null,
      });
      setReplyDrafts((prev) => ({ ...prev, [notif.id]: '' }));
      setExpandedReplyIds((prev) => ({ ...prev, [notif.id]: false }));
      onNotify(`Replied to @${actorHandle}`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not post reply.',
        'error'
      );
    } finally {
      setSendingReplyId(null);
    }
  }

  function renderNotificationRow(notif: AppNotification) {
    const actor = notif.actor_id ? profilesById[notif.actor_id] : undefined;
    const actorHandle = actor?.username || 'member';
    const targetComment = notif.comment_id
      ? commentsById[notif.comment_id]
      : undefined;
    const isCommentNotif =
      notif.kind === 'post_comment' ||
      notif.kind === 'comment_reply' ||
      Boolean(targetComment);

    const isCommentLiked = Boolean(
      targetComment?.comment_reactions?.some(
        (r) => r.user_id === currentUserId && r.emoji === '❤️'
      )
    );
    const commentHeartCount =
      targetComment?.comment_reactions?.filter((r) => r.emoji === '❤️')
        .length ?? 0;

    // Inline replies authored by current user under this thread
    const myInlineReplies = targetComment
      ? comments.filter(
          (c) =>
            c.post_id === targetComment.post_id &&
            c.author_id === currentUserId &&
            (c.parent_comment_id === targetComment.id ||
              (targetComment.parent_comment_id &&
                c.parent_comment_id === targetComment.parent_comment_id &&
                Date.parse(c.created_at) >= Date.parse(targetComment.created_at)))
        )
      : [];

    const relatedPost = notif.post_id
      ? postsById[notif.post_id]
      : targetComment
        ? postsById[targetComment.post_id]
        : undefined;
    const relatedPostThumb = relatedPost
      ? normalizePostMediaItems(relatedPost).find((m) => m.type === 'image')
          ?.url ?? null
      : null;
    const relatedStory = notif.story_id ? storiesById[notif.story_id] : undefined;
    const thumbUrl =
      relatedPostThumb ??
      (relatedStory?.media_type === 'image' ? relatedStory.media_url : null);

    const replyExpanded = Boolean(expandedReplyIds[notif.id]);
    const popKey = likedPopKeys[notif.id] ?? 0;

    return (
      <div
        key={notif.id}
        data-testid={`notification-item-${notif.kind}`}
        className={`rounded-2xl border px-3.5 py-3 transition ${
          notif.read_at
            ? 'border-[var(--border)] bg-[var(--surface)]'
            : 'border-[var(--text)]/35 bg-[var(--surface-2)]'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          {/* Avatar + Kind Badge */}
          <button
            type="button"
            onClick={() => {
              if (notif.actor_id) {
                onClose();
                onOpenUserPopup(notif.actor_id);
              } else {
                onOpenNotification(notif);
              }
            }}
            className="relative shrink-0 cursor-pointer"
          >
            <UserAvatar
              avatarUrl={actor?.avatar_url}
              avatarIcon={actor?.avatar_icon}
              username={actorHandle}
              size="md"
            />
            <span className="absolute -bottom-1 -right-1">
              <NotificationKindBadge kind={notif.kind} />
            </span>
          </button>

          {/* Main Body */}
          <div className="min-w-0 flex-1 space-y-1.5">
            <button
              type="button"
              onClick={() => onOpenNotification(notif)}
              className="block w-full text-left cursor-pointer"
            >
              <p className="text-xs leading-snug font-semibold text-[var(--text)] sm:text-[13px]">
                {notif.message}
              </p>
              {targetComment?.content && (
                <p
                  data-testid="notif-comment-preview"
                  className="mt-1 line-clamp-2 border-l-2 border-[var(--border)] pl-2.5 text-xs text-[var(--text-muted)]"
                >
                  “{targetComment.content}”
                </p>
              )}
              <p className="mt-1 text-[11px] font-medium text-[var(--text-muted)]">
                {formatRelativeTime(notif.created_at, nowMs)}
                {notif.kind === 'circle_join_request'
                  ? ' · Open Circle Admin'
                  : notif.circle_id
                    ? ' · View Circle'
                    : ''}
              </p>
            </button>

            {/* Inline Comment Actions: Like (Heart toggle + pop) & Reply (Compact Unified Pill) */}
            {isCommentNotif && (targetComment || notif.post_id) && (
              <div className="pt-0.5 space-y-2">
                <div className="flex items-center gap-3">
                  {targetComment && (
                    <button
                      type="button"
                      data-testid="notif-comment-like-btn"
                      aria-pressed={isCommentLiked}
                      onClick={() =>
                        handleInlineCommentLike(notif.id, targetComment)
                      }
                      className={`inline-flex min-h-[28px] items-center gap-1 rounded-full border px-2.5 text-[11px] font-bold transition active:scale-95 cursor-pointer ${
                        isCommentLiked
                          ? 'border-[#EF4444]/40 bg-[#EF4444]/12 text-[#EF4444]'
                          : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      <Heart
                        key={popKey}
                        className={`h-3.5 w-3.5 ${
                          popKey > 0 ? 'animate-cc-heart-pop' : ''
                        } ${
                          isCommentLiked ? 'fill-[#EF4444] text-[#EF4444]' : ''
                        }`}
                      />
                      <span>{isCommentLiked ? 'Liked' : 'Like'}</span>
                      {commentHeartCount > 0 && (
                        <span className="tabular-nums">{commentHeartCount}</span>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="notif-comment-reply-toggle"
                    aria-expanded={replyExpanded}
                    onClick={() =>
                      setExpandedReplyIds((prev) => ({
                        ...prev,
                        [notif.id]: !prev[notif.id],
                      }))
                    }
                    className={`inline-flex min-h-[28px] items-center gap-1 rounded-full border px-2.5 text-[11px] font-bold transition cursor-pointer ${
                      replyExpanded
                        ? 'border-[var(--text)] bg-[var(--text)] text-[var(--bg)]'
                        : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    <CornerDownRight className="h-3 w-3" />
                    <span>Reply</span>
                  </button>
                </div>

                {myInlineReplies.length > 0 && (
                  <div
                    data-testid="notif-inline-replies-list"
                    className="space-y-1 border-l-2 border-[var(--border)] pl-2.5"
                  >
                    {myInlineReplies.slice(-2).map((rep) => (
                      <p
                        key={rep.id}
                        className="text-[11px] text-[var(--text-muted)]"
                      >
                        <strong className="text-[var(--text)]">You:</strong>{' '}
                        {rep.content}
                      </p>
                    ))}
                  </div>
                )}

                <div
                  className="cc-collapse"
                  data-open={replyExpanded ? 'true' : 'false'}
                >
                  <div>
                    <form
                      onSubmit={(e) =>
                        void handleInlineCommentReply(e, notif, targetComment)
                      }
                      className="flex items-center gap-1.5 pt-1"
                    >
                      <div className="flex min-h-[38px] flex-1 items-center rounded-full border border-[var(--border)] bg-[var(--bg)] pl-3.5 pr-1 focus-within:border-[var(--text)]">
                        <input
                          type="text"
                          data-testid="notif-comment-reply-input"
                          value={replyDrafts[notif.id] ?? ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [notif.id]: e.target.value,
                            }))
                          }
                          maxLength={500}
                          placeholder={`Reply to @${actorHandle}...`}
                          className="min-w-0 flex-1 bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none"
                        />
                        <button
                          type="submit"
                          data-testid="notif-comment-reply-send"
                          aria-label="Send inline comment reply"
                          disabled={
                            !(replyDrafts[notif.id] ?? '').trim() ||
                            sendingReplyId === notif.id
                          }
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--text)] text-[var(--bg)] transition hover:opacity-90 active:scale-95 disabled:opacity-35 cursor-pointer"
                        >
                          {sendingReplyId === notif.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <DirectMessageNavIcon className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Thumbnail or Unread Dot */}
          <div className="flex shrink-0 items-center gap-2">
            {thumbUrl && (
              <button
                type="button"
                onClick={() => onOpenNotification(notif)}
                aria-label="Open media"
                className="h-11 w-11 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-2)] cursor-pointer"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={thumbUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              </button>
            )}
            {!notif.read_at && (
              <span
                aria-label="Unread"
                className="h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500"
              />
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
      data-testid="fullscreen-notifications-page"
      className="cc-panel fixed inset-0 z-50 flex h-[100dvh] w-full flex-col bg-[var(--bg)] text-[var(--text)]"
    >
      {/* Top Sticky Header */}
      <header className="shrink-0 border-b border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-md safe-pt safe-px">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-2 px-3 py-3 sm:px-4">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              data-testid="notifications-back-btn"
              aria-label="Back from notifications"
              onClick={onClose}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-[var(--text)] sm:text-lg">
                Notifications
              </h1>
              <p className="text-[11px] font-medium text-[var(--text-muted)]">
                <strong className="text-[#22C55E]">{cityOnlineCount}</strong>{' '}
                online right now in {cityName}
              </p>
            </div>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              data-testid="notifications-mark-all-read"
              onClick={onMarkAllRead}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Mark all read</span>
            </button>
          )}
        </div>
      </header>

      {/* Scrollable Full-Screen Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain safe-pb">
        <div className="mx-auto w-full max-w-2xl space-y-6 px-3 py-4 pb-16 sm:px-4">
          {/* Pending Follow Requests Section */}
          {incomingFollowRequests.length > 0 && (
            <section
              aria-label="Follow requests"
              data-testid="notifications-follow-requests"
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Follow Requests ({incomingFollowRequests.length})
                </h2>
              </div>

              <div className="space-y-2">
                {incomingFollowRequests.map((req) => {
                  const sender = profilesById[req.follower_id];
                  const handle = sender?.username || 'member';
                  const busy = respondingFollowId === req.id;

                  return (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenUserPopup(req.follower_id);
                        }}
                        className="flex items-center gap-2.5 text-left cursor-pointer"
                      >
                        <UserAvatar
                          avatarUrl={sender?.avatar_url}
                          avatarIcon={sender?.avatar_icon}
                          username={handle}
                          size="sm"
                        />
                        <div>
                          <p className="text-xs font-extrabold text-[var(--text)]">
                            @{handle}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            Requested to follow you
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleRespondFollow(req, 'confirm')
                          }
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-[var(--text)] px-3.5 text-xs font-extrabold text-[var(--bg)] disabled:opacity-60 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Confirm</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleRespondFollow(req, 'delete')
                          }
                          className="inline-flex min-h-[34px] items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] disabled:opacity-60 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Empty State */}
          {grouped.today.length === 0 &&
          grouped.earlier.length === 0 &&
          incomingFollowRequests.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-6 py-16 text-center space-y-3">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]">
                <Bell className="h-5 w-5" />
              </span>
              <div className="space-y-1">
                <p className="text-sm font-extrabold text-[var(--text)]">
                  All caught up
                </p>
                <p className="max-w-xs text-xs leading-relaxed text-[var(--text-muted)]">
                  Likes, comments, story replies, follow requests, and circle
                  approvals in {cityName} show up right here.
                </p>
              </div>
            </div>
          ) : (
            <>
              {grouped.today.length > 0 && (
                <section
                  aria-label="Today notifications"
                  data-testid="notifications-group-today"
                  className="space-y-2.5"
                >
                  <div className="flex items-center gap-1.5 px-1">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                      Today
                    </h2>
                  </div>
                  <div className="space-y-2.5">
                    {grouped.today.map((notif) => renderNotificationRow(notif))}
                  </div>
                </section>
              )}

              {grouped.earlier.length > 0 && (
                <section
                  aria-label="Earlier notifications"
                  data-testid="notifications-group-earlier"
                  className="space-y-2.5"
                >
                  <div className="px-1">
                    <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                      Earlier
                    </h2>
                  </div>
                  <div className="space-y-2.5">
                    {grouped.earlier.map((notif) =>
                      renderNotificationRow(notif)
                    )}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
