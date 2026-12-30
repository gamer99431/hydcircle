'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bookmark,
  Briefcase,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Flag,
  Gamepad2,
  Heart,
  Lock,
  MapPin,
  Maximize2,
  MessageCircle,
  Mic,
  MoreHorizontal,
  Pin,
  Play,
  RotateCcw,
  ShieldBan,
  Star,
  Trash2,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DirectMessageNavIcon } from '@/components/circles/CircleCategoryMeta';
import { FollowActionButton } from '@/components/FollowListModal';
import FullScreenVideoViewer from '@/components/FullScreenVideoViewer';
import { Motion } from '@/components/Motion';
import PostComments from '@/components/PostComments';
import UserAvatar from '@/components/UserAvatar';
import {
  extractHashtags,
  extractMentions,
  formatRelativeTime,
  tokenizeRichText,
} from '@/lib/feed-utils';
import { formatBytes } from '@/lib/media';
import {
  normalizePostMediaItems,
  resolvePostFrameAspect,
} from '@/lib/post-media';
import { getRoleMeta, isStaffRole } from '@/lib/rbac';
import { supabase } from '@/lib/supabase';
import { useAppBackLayer } from '@/lib/use-app-history';
import type { CommentActions } from '@/lib/use-feed-comments';
import type {
  Comment,
  Follow,
  MeetupRsvp,
  PollVote,
  Post,
  PostLike,
  PostVisibility,
  PublicProfile,
  UserRole,
} from '@/lib/types';

interface PostCardProps {
  post: Post;
  author: PublicProfile | undefined;
  currentUserId: string;
  currentUsername: string;
  currentUserRole: UserRole;
  profilesById: Record<string, PublicProfile>;
  likes: PostLike[];
  pollVotes: PollVote[];
  meetupRsvps: MeetupRsvp[];
  comments: Comment[];
  follows?: readonly Follow[];
  nowMs: number;
  isLocalPreview?: boolean;
  onSelectHashtag: (slug: string) => void;
  onSelectMention: (username: string) => void;
  onPostUpdated: (updated: Post) => void;
  onPostDeleted: (postId: string) => void;
  onLikeToggled: (postId: string, liked: boolean) => void;
  onPollVoted: (postId: string, optionIndex: number) => void;
  onMeetupRsvped: (
    postId: string,
    status: 'going' | 'interested' | null
  ) => void;
  onFollowUpserted?: (follow: Follow) => void;
  onFollowRemoved?: (followId: string) => void;
  commentActions: CommentActions;
  onUserBlocked: (blockedUserId: string, blockedUsername: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const REPORT_REASONS = [
  'Spam, scam, or fake referral',
  'Harassment, hate speech, or abuse',
  'Inappropriate or unsafe media',
  'Sharing private personal information',
] as const;

function readBookmarks(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const saved = JSON.parse(
      window.localStorage.getItem('hydcircle_bookmarks') ?? '[]'
    );
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export default function PostCard({
  post,
  author,
  currentUserId,
  currentUsername,
  currentUserRole,
  profilesById,
  likes,
  pollVotes,
  meetupRsvps,
  comments,
  follows = [],
  nowMs,
  isLocalPreview = false,
  onSelectHashtag,
  onSelectMention,
  onPostUpdated,
  onPostDeleted,
  onLikeToggled,
  onPollVoted,
  onMeetupRsvped,
  onFollowUpserted,
  onFollowRemoved,
  commentActions,
  onUserBlocked,
  onNotify,
}: PostCardProps) {
  const isOwnPost = post.author_id === currentUserId;
  const viewerIsStaff = isStaffRole(currentUserRole);
  const authorUsername =
    author?.username || (isOwnPost ? currentUsername : 'member');
  const authorIcon = author?.avatar_icon || '🦊';
  const authorAvatarUrl = author?.avatar_url || null;
  const authorRoleMeta =
    author && isStaffRole(author.role) ? getRoleMeta(author.role) : null;

  const [menuOpen, setMenuOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [bookmarked, setBookmarked] = useState(() =>
    readBookmarks().includes(post.id)
  );

  // Micro-transition & media playback states
  const [heartPopKey, setHeartPopKey] = useState(0);
  const [doubleTapBurstKey, setDoubleTapBurstKey] = useState(0);
  const lastMediaTapRef = useRef<number>(0);

  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [activeSlide, setActiveSlide] = useState(0);

  const inlineVideoRef = useRef<HTMLVideoElement | null>(null);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoEnded, setVideoEnded] = useState(false);
  const [videoMuted, setVideoMuted] = useState(true);
  const [fullScreenVideoUrl, setFullScreenVideoUrl] = useState<string | null>(
    null
  );

  const mediaItems = useMemo(() => normalizePostMediaItems(post), [post]);
  const frameAspect = useMemo(
    () => resolvePostFrameAspect(mediaItems),
    [mediaItems]
  );

  const isSingleVideoPost =
    mediaItems.length === 1 && mediaItems[0].type === 'video';
  const isPhotoOrCarouselPost =
    mediaItems.length >= 2 ||
    (mediaItems.length === 1 && mediaItems[0].type === 'image');

  function handleToggleBookmark() {
    const next = !bookmarked;
    const saved = new Set(readBookmarks());
    if (next) saved.add(post.id);
    else saved.delete(post.id);
    try {
      window.localStorage.setItem(
        'hydcircle_bookmarks',
        JSON.stringify([...saved])
      );
    } catch {
      onNotify('Could not update bookmarks on this device.', 'error');
      return;
    }
    setBookmarked(next);
    onNotify(
      next ? 'Post saved to bookmarks' : 'Removed from bookmarks',
      'info'
    );
  }

  async function handleSharePost() {
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?post=${encodeURIComponent(post.id)}`
        : '';
    const shareText = post.content
      ? `CityCircle · ${post.content.slice(0, 120)}`
      : 'Check out this post on CityCircle';
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: 'CityCircle',
          text: shareText,
          url: shareUrl,
        });
        return;
      }
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        shareUrl
      ) {
        await navigator.clipboard.writeText(shareUrl);
        onNotify('CityCircle post link copied!', 'success');
        return;
      }
    } catch {
      return;
    }
    onNotify('Post link ready to share', 'info');
  }

  // Edit post state
  const [editingPost, setEditingPost] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [editVisibility, setEditVisibility] = useState<PostVisibility>(
    post.visibility
  );
  const [savingEdit, setSavingEdit] = useState(false);

  // In-page modals (Delete / Report / Block — zero alert/confirm!)
  const [confirmDeleteModal, setConfirmDeleteModal] = useState(false);
  const [deletingPost, setDeletingPost] = useState(false);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [blockingUser, setBlockingUser] = useState(false);

  useEffect(() => {
    if (
      !confirmDeleteModal &&
      !reportModalOpen &&
      !blockModalOpen &&
      !menuOpen
    ) {
      return;
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (confirmDeleteModal) setConfirmDeleteModal(false);
      else if (reportModalOpen) setReportModalOpen(false);
      else if (blockModalOpen) setBlockModalOpen(false);
      else if (menuOpen) setMenuOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [blockModalOpen, confirmDeleteModal, menuOpen, reportModalOpen]);

  useAppBackLayer({
    kind: 'post-comments',
    active: commentsOpen,
    onClose: () => setCommentsOpen(false),
  });
  useAppBackLayer({
    kind: 'post-menu',
    active: menuOpen,
    onClose: () => setMenuOpen(false),
  });
  useAppBackLayer({
    kind: 'post-edit',
    active: editingPost,
    onClose: () => setEditingPost(false),
  });
  useAppBackLayer({
    kind: 'post-delete-confirm',
    active: confirmDeleteModal,
    onClose: () => setConfirmDeleteModal(false),
  });
  useAppBackLayer({
    kind: 'post-report',
    active: reportModalOpen,
    onClose: () => setReportModalOpen(false),
  });
  useAppBackLayer({
    kind: 'post-block',
    active: blockModalOpen,
    onClose: () => setBlockModalOpen(false),
  });

  const isLiked = likes.some((l) => l.user_id === currentUserId);
  const myPollVote = pollVotes.find((v) => v.user_id === currentUserId);
  const myRsvp = meetupRsvps.find((r) => r.user_id === currentUserId);

  const goingCount = meetupRsvps.filter((r) => r.status === 'going').length;
  const interestedCount = meetupRsvps.filter(
    (r) => r.status === 'interested'
  ).length;

  function renderRichContent(text: string) {
    const tokens = tokenizeRichText(text);
    return tokens.map((tok, idx) => {
      if (tok.type === 'hashtag') {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onSelectHashtag(tok.value)}
            className="max-w-full text-left font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
          >
            {tok.raw}
          </button>
        );
      }
      if (tok.type === 'mention') {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onSelectMention(tok.value)}
            className="max-w-full text-left font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
          >
            {tok.raw}
          </button>
        );
      }
      return <span key={idx}>{tok.raw}</span>;
    });
  }

  async function handleToggleLike(forceLikeOnly = false) {
    if (forceLikeOnly && isLiked) {
      setHeartPopKey((k) => k + 1);
      return;
    }
    const nextLiked = forceLikeOnly ? true : !isLiked;
    setHeartPopKey((k) => k + 1);
    onLikeToggled(post.id, nextLiked);

    if (isLocalPreview) return;

    if (nextLiked) {
      const { error } = await supabase
        .from('post_likes')
        .upsert(
          { post_id: post.id, user_id: currentUserId },
          { onConflict: 'post_id,user_id' }
        );
      if (error) {
        onLikeToggled(post.id, !nextLiked);
        onNotify(error.message, 'error');
      }
    } else {
      const { error } = await supabase
        .from('post_likes')
        .delete()
        .eq('post_id', post.id)
        .eq('user_id', currentUserId);
      if (error) {
        onLikeToggled(post.id, !nextLiked);
        onNotify(error.message, 'error');
      }
    }
  }

  function handleMediaTapForDoubleLike() {
    const now = performance.now();
    if (now - lastMediaTapRef.current < 300) {
      setDoubleTapBurstKey((k) => k + 1);
      void handleToggleLike(true);
      lastMediaTapRef.current = 0;
    } else {
      lastMediaTapRef.current = now;
    }
  }

  function scrollCarouselTo(nextIndex: number) {
    const track = carouselRef.current;
    if (!track || mediaItems.length <= 1) return;
    const clamped = Math.max(0, Math.min(mediaItems.length - 1, nextIndex));
    setActiveSlide(clamped);
    track.scrollTo({
      left: clamped * track.clientWidth,
      behavior: 'smooth',
    });
  }

  function handleCarouselScroll() {
    const track = carouselRef.current;
    if (!track || track.clientWidth <= 0) return;
    const index = Math.round(track.scrollLeft / track.clientWidth);
    if (index !== activeSlide && index >= 0 && index < mediaItems.length) {
      setActiveSlide(index);
    }
  }

  function toggleInlineVideoPlay() {
    const vid = inlineVideoRef.current;
    if (!vid) return;
    if (videoEnded) {
      setVideoEnded(false);
      vid.currentTime = 0;
      void vid.play();
      setVideoPlaying(true);
      return;
    }
    if (vid.paused) {
      void vid.play();
      setVideoPlaying(true);
    } else {
      vid.pause();
      setVideoPlaying(false);
    }
  }

  function handleWatchAgainInline() {
    const vid = inlineVideoRef.current;
    if (!vid) return;
    setVideoEnded(false);
    vid.currentTime = 0;
    void vid.play();
    setVideoPlaying(true);
  }

  async function handleVotePoll(optionIndex: number) {
    onPollVoted(post.id, optionIndex);
    if (isLocalPreview) return;

    const { error } = await supabase.from('poll_votes').upsert(
      {
        post_id: post.id,
        user_id: currentUserId,
        option_index: optionIndex,
      },
      { onConflict: 'post_id,user_id' }
    );
    if (error) {
      onNotify(error.message, 'error');
    }
  }

  async function handleToggleRsvp(targetStatus: 'going' | 'interested') {
    const nextStatus = myRsvp?.status === targetStatus ? null : targetStatus;
    onMeetupRsvped(post.id, nextStatus);
    if (isLocalPreview) return;

    if (nextStatus === null) {
      const { error } = await supabase
        .from('meetup_rsvps')
        .delete()
        .eq('post_id', post.id)
        .eq('user_id', currentUserId);
      if (error) onNotify(error.message, 'error');
    } else {
      const { error } = await supabase.from('meetup_rsvps').upsert(
        {
          post_id: post.id,
          user_id: currentUserId,
          status: nextStatus,
        },
        { onConflict: 'post_id,user_id' }
      );
      if (error) onNotify(error.message, 'error');
    }
  }

  async function handleToggleSquad() {
    const currentSquad = Array.isArray(post.payload.squad_user_ids)
      ? post.payload.squad_user_ids
      : [post.author_id];
    const maxSlots = post.payload.max_slots ?? 5;
    const inSquad = currentSquad.includes(currentUserId);

    if (!inSquad && currentSquad.length >= maxSlots) {
      onNotify('This gaming squad is already full!', 'info');
      return;
    }

    const nextSquad = inSquad
      ? currentSquad.filter((id) => id !== currentUserId)
      : [...currentSquad, currentUserId];

    const nextPayload = { ...post.payload, squad_user_ids: nextSquad };
    const optimistic: Post = { ...post, payload: nextPayload };
    onPostUpdated(optimistic);

    if (isLocalPreview) {
      onNotify(inSquad ? 'Left squad.' : 'Joined gaming squad!', 'success');
      return;
    }

    const { error } = await supabase
      .from('posts')
      .update({ payload: nextPayload })
      .eq('id', post.id);
    if (error) {
      onPostUpdated(post);
      onNotify(error.message, 'error');
    } else {
      onNotify(inSquad ? 'Left squad.' : 'Joined gaming squad!', 'success');
    }
  }

  async function handleTogglePin() {
    setMenuOpen(false);
    const nextPinned = !post.is_pinned;
    const optimistic: Post = { ...post, is_pinned: nextPinned };
    onPostUpdated(optimistic);

    if (isLocalPreview) {
      onNotify(nextPinned ? 'Post pinned.' : 'Post unpinned.', 'info');
      return;
    }

    const { error } = await supabase
      .from('posts')
      .update({ is_pinned: nextPinned })
      .eq('id', post.id);

    if (error) {
      onPostUpdated(post);
      onNotify(error.message, 'error');
    } else {
      onNotify(nextPinned ? 'Post pinned.' : 'Post unpinned.', 'info');
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    const cleanText = editContent.trim();
    if (post.post_type === 'text' && !cleanText) {
      onNotify('Post text cannot be empty.', 'error');
      return;
    }

    const nextHashtags = extractHashtags(cleanText);
    const nextMentions = extractMentions(cleanText);
    const updatedLocal: Post = {
      ...post,
      content: cleanText,
      visibility: editVisibility,
      hashtags: nextHashtags,
      mentions: nextMentions,
      updated_at: new Date().toISOString(),
    };

    if (isLocalPreview) {
      onPostUpdated(updatedLocal);
      setEditingPost(false);
      onNotify('Post updated!', 'success');
      return;
    }

    setSavingEdit(true);
    const { data, error } = await supabase
      .from('posts')
      .update({
        content: cleanText,
        visibility: editVisibility,
        hashtags: nextHashtags,
        mentions: nextMentions,
      })
      .eq('id', post.id)
      .select('*')
      .single();
    setSavingEdit(false);

    if (error || !data) {
      onNotify(error?.message || 'Could not update post.', 'error');
      return;
    }

    onPostUpdated(data as Post);
    setEditingPost(false);
    onNotify('Post updated!', 'success');
  }

  async function handleConfirmDeletePost() {
    if (isLocalPreview) {
      setConfirmDeleteModal(false);
      onPostDeleted(post.id);
      onNotify('Post deleted.', 'info');
      return;
    }

    setDeletingPost(true);
    const { error } = await supabase.from('posts').delete().eq('id', post.id);
    setDeletingPost(false);

    if (error) {
      onNotify(error.message, 'error');
      return;
    }

    setConfirmDeleteModal(false);
    onPostDeleted(post.id);
    onNotify('Post deleted.', 'info');
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    const combinedReason = reportDetails.trim()
      ? `${reportReason} — ${reportDetails.trim()}`
      : reportReason;

    if (isLocalPreview) {
      setReportModalOpen(false);
      setReportDetails('');
      onNotify('Report submitted to CityCircle moderators.', 'success');
      return;
    }

    setSubmittingReport(true);
    const { error } = await supabase.from('reports').insert({
      reporter_id: currentUserId,
      target_type: 'post',
      target_id: post.id,
      reason: combinedReason,
    });
    setSubmittingReport(false);

    if (error) {
      onNotify(error.message, 'error');
      return;
    }

    setReportModalOpen(false);
    setReportDetails('');
    onNotify('Report submitted to CityCircle moderators.', 'success');
  }

  async function handleConfirmBlock() {
    if (isLocalPreview) {
      setBlockModalOpen(false);
      onUserBlocked(post.author_id, authorUsername);
      return;
    }

    setBlockingUser(true);
    const { error } = await supabase.from('blocks').upsert(
      {
        blocker_id: currentUserId,
        blocked_id: post.author_id,
      },
      { onConflict: 'blocker_id,blocked_id' }
    );
    setBlockingUser(false);

    if (error) {
      onNotify(error.message, 'error');
      return;
    }

    setBlockModalOpen(false);
    onUserBlocked(post.author_id, authorUsername);
  }

  const totalPollVotes = pollVotes.length;
  const squadMembers = Array.isArray(post.payload.squad_user_ids)
    ? post.payload.squad_user_ids
    : [post.author_id];
  const joinedSquad = squadMembers.includes(currentUserId);
  const isInstagramMediaLayout = isPhotoOrCarouselPost || isSingleVideoPost;

  function renderOverflowMenu(onDarkOverlay = false) {
    return (
      <div className="relative">
        <button
          type="button"
          aria-label="Post actions"
          onClick={() => setMenuOpen((prev) => !prev)}
          className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition cursor-pointer ${
            onDarkOverlay
              ? 'bg-black/45 text-white backdrop-blur-xs hover:bg-black/70'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
          }`}
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>

        <Motion kind="modal">
          {menuOpen && (
            <div className="cc-panel absolute right-0 top-9 z-30 w-48 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 text-[var(--text)] shadow-2xl">
              {(isOwnPost || viewerIsStaff) && (
                <button
                  type="button"
                  onClick={() => void handleTogglePin()}
                  className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <Pin className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  <span>{post.is_pinned ? 'Unpin post' : 'Pin post'}</span>
                </button>
              )}

              {isOwnPost && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setEditContent(post.content);
                    setEditVisibility(post.visibility);
                    setEditingPost(true);
                  }}
                  className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  <span>Edit post</span>
                </button>
              )}

              {(isOwnPost || viewerIsStaff) && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setConfirmDeleteModal(true);
                  }}
                  className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-[var(--danger)] hover:bg-rose-500/10 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete post</span>
                </button>
              )}

              {!isOwnPost && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setReportModalOpen(true);
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                  >
                    <Flag className="h-3.5 w-3.5 text-[var(--warning)]" />
                    <span>Report post</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setBlockModalOpen(true);
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-[var(--danger)] hover:bg-rose-500/10 cursor-pointer"
                  >
                    <ShieldBan className="h-3.5 w-3.5" />
                    <span>Block @{authorUsername}</span>
                  </button>
                </>
              )}
            </div>
          )}
        </Motion>
      </div>
    );
  }

  function renderInstagramActionBar() {
    return (
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            data-testid={`like-btn-${post.id}`}
            aria-label={isLiked ? 'Unlike post' : 'Like post'}
            aria-pressed={isLiked}
            onClick={() => void handleToggleLike()}
            className="inline-flex h-9 items-center gap-1.5 text-[var(--text)] transition active:scale-90 cursor-pointer"
          >
            <Heart
              key={heartPopKey}
              className={`h-6 w-6 ${
                heartPopKey > 0 ? 'animate-cc-heart-pop' : ''
              } ${
                isLiked
                  ? 'fill-[#EF4444] text-[#EF4444]'
                  : 'text-[var(--text)] hover:opacity-75'
              }`}
              strokeWidth={2}
            />
          </button>

          <button
            type="button"
            data-testid={`comment-toggle-btn-${post.id}`}
            aria-label="Toggle comments"
            aria-expanded={commentsOpen}
            onClick={() => setCommentsOpen((prev) => !prev)}
            className="inline-flex h-9 items-center gap-1.5 text-[var(--text)] transition hover:opacity-75 active:scale-90 cursor-pointer"
          >
            <MessageCircle className="h-6 w-6" strokeWidth={2} />
            {comments.length > 0 && (
              <span className="text-xs font-bold tabular-nums">
                {comments.length}
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid={`share-btn-${post.id}`}
            aria-label="Share post"
            onClick={() => void handleSharePost()}
            className="inline-flex h-9 items-center justify-center text-[var(--text)] transition hover:opacity-75 active:scale-90 cursor-pointer"
          >
            <DirectMessageNavIcon className="h-[22px] w-[22px]" />
          </button>
        </div>

        <button
          type="button"
          data-testid={`bookmark-btn-${post.id}`}
          aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark post'}
          onClick={handleToggleBookmark}
          className="inline-flex h-9 items-center justify-center text-[var(--text)] transition hover:opacity-75 active:scale-90 cursor-pointer"
        >
          <Bookmark
            className={`h-6 w-6 ${bookmarked ? 'fill-current' : ''}`}
            strokeWidth={2}
          />
        </button>
      </div>
    );
  }

  return (
    <article
      data-testid={`post-card-${post.id}`}
      data-post-id={post.id}
      className={`min-w-0 [overflow-wrap:anywhere] bg-[var(--thread-bg)] ${
        isInstagramMediaLayout
          ? '-mx-3 border-y border-[var(--border)] sm:mx-0 sm:overflow-hidden sm:rounded-2xl sm:border'
          : 'rounded-2xl border border-[var(--border)] p-4 sm:p-5 shadow-xs space-y-3.5'
      }`}
    >
      {/* =====================================================================
          INSTAGRAM PHOTO / CAROUSEL / FEED VIDEO LAYOUT
         ===================================================================== */}
      {isInstagramMediaLayout ? (
        <div>
          {/* Top Header Row — Shown ABOVE media for Photo / Carousel posts */}
          {isPhotoOrCarouselPost && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onSelectMention(authorUsername)}
                  className="shrink-0 cursor-pointer"
                >
                  <UserAvatar
                    avatarUrl={authorAvatarUrl}
                    avatarIcon={authorIcon}
                    username={authorUsername}
                    size="sm"
                  />
                </button>

                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectMention(authorUsername)}
                    className="truncate text-sm font-extrabold text-[var(--text)] hover:opacity-80 cursor-pointer"
                  >
                    @{authorUsername}
                  </button>

                  {authorRoleMeta && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${authorRoleMeta.badgeClass}`}
                    >
                      <span>{authorRoleMeta.emoji}</span>
                      <span>{authorRoleMeta.label}</span>
                    </span>
                  )}

                  {post.visibility === 'private' && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-muted)]">
                      <Lock className="h-2.5 w-2.5" />
                      <span>Following</span>
                    </span>
                  )}
                </div>
              </div>

              {renderOverflowMenu(false)}
            </div>
          )}

          {/* SINGLE PHOTO OR 2..10 CAROUSEL FRAME */}
          {isPhotoOrCarouselPost && (
            <div
              data-testid="post-photo-frame"
              onClick={handleMediaTapForDoubleLike}
              className={`relative w-full overflow-hidden bg-black select-none ${
                mediaItems.length >= 2 || frameAspect === '1:1'
                  ? 'aspect-square'
                  : 'aspect-[9/16] max-h-[75dvh] sm:max-h-[600px]'
              }`}
            >
              {mediaItems.length === 1 ? (
                // Single Photo — ZERO permanent overlays blocking the photo!
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={mediaItems[0].url}
                  alt={post.content || `Photo by @${authorUsername}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <>
                  <div
                    ref={carouselRef}
                    onScroll={handleCarouselScroll}
                    data-testid="post-media-carousel"
                    className="flex h-full w-full snap-x snap-mandatory overflow-x-auto no-scrollbar"
                  >
                    {mediaItems.map((item, idx) => (
                      <div
                        key={`${item.url.slice(0, 24)}-${idx}`}
                        className="relative h-full w-full shrink-0 snap-center overflow-hidden bg-black"
                      >
                        {item.type === 'video' ? (
                          <div className="relative h-full w-full">
                            <video
                              src={item.url}
                              playsInline
                              controls
                              preload="metadata"
                              className="h-full w-full object-cover"
                            />
                            <button
                              type="button"
                              aria-label="Open video full screen"
                              onClick={(e) => {
                                e.stopPropagation();
                                setFullScreenVideoUrl(item.url);
                              }}
                              className="absolute right-3 bottom-12 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-xs cursor-pointer"
                            >
                              <Maximize2 className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.url}
                            alt={`Slide ${idx + 1} of ${mediaItems.length}`}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Multi-item only: Top-right 1/N pill */}
                  <span
                    data-testid="carousel-counter-pill"
                    className="pointer-events-none absolute right-3 top-3 z-10 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-extrabold tabular-nums text-white backdrop-blur-xs"
                  >
                    {activeSlide + 1}/{mediaItems.length}
                  </span>

                  {/* Desktop subtle prev/next controls */}
                  {activeSlide > 0 && (
                    <button
                      type="button"
                      aria-label="Previous slide"
                      onClick={(e) => {
                        e.stopPropagation();
                        scrollCarouselTo(activeSlide - 1);
                      }}
                      className="hidden sm:inline-flex absolute left-2.5 top-1/2 -translate-y-1/2 z-10 h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs hover:bg-black/80 cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                  )}
                  {activeSlide < mediaItems.length - 1 && (
                    <button
                      type="button"
                      aria-label="Next slide"
                      onClick={(e) => {
                        e.stopPropagation();
                        scrollCarouselTo(activeSlide + 1);
                      }}
                      className="hidden sm:inline-flex absolute right-2.5 top-1/2 -translate-y-1/2 z-10 h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs hover:bg-black/80 cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  )}
                </>
              )}

              {/* Transient double-tap center heart burst */}
              {doubleTapBurstKey > 0 && (
                <span
                  key={doubleTapBurstKey}
                  aria-hidden
                  className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
                >
                  <Heart className="h-20 w-20 animate-cc-heart-burst fill-white text-white drop-shadow-2xl" />
                </span>
              )}
            </div>
          )}

          {/* INSTAGRAM FEED VIDEO LAYOUT (Top overlay ONLY, NOTHING on bottom of video) */}
          {isSingleVideoPost && (
            <div
              data-testid="post-video-frame"
              onClick={() => {
                handleMediaTapForDoubleLike();
                toggleInlineVideoPlay();
              }}
              className="relative aspect-[9/16] max-h-[75dvh] w-full overflow-hidden bg-black select-none sm:max-h-[600px]"
            >
              <video
                ref={inlineVideoRef}
                src={mediaItems[0].url}
                muted={videoMuted}
                playsInline
                preload="metadata"
                onPlay={() => {
                  setVideoPlaying(true);
                  setVideoEnded(false);
                }}
                onPause={() => {
                  if (!inlineVideoRef.current?.ended) {
                    setVideoPlaying(false);
                  }
                }}
                onEnded={() => {
                  setVideoPlaying(false);
                  setVideoEnded(true);
                }}
                className="h-full w-full object-cover"
              />

              {/* Top-ONLY header scrim: Avatar + @username on left; Follow + Mute + FullScreen + ... on right */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 bg-gradient-to-b from-black/80 via-black/30 to-transparent px-3.5 pb-6 pt-3"
              >
                <button
                  type="button"
                  onClick={() => onSelectMention(authorUsername)}
                  className="flex min-w-0 items-center gap-2 text-left text-white cursor-pointer"
                >
                  <UserAvatar
                    avatarUrl={authorAvatarUrl}
                    avatarIcon={authorIcon}
                    username={authorUsername}
                    size="sm"
                  />
                  <span className="truncate text-sm font-extrabold drop-shadow-xs">
                    @{authorUsername}
                  </span>
                </button>

                <div className="flex shrink-0 items-center gap-1.5">
                  {!isOwnPost &&
                    author &&
                    onFollowUpserted &&
                    onFollowRemoved && (
                      <FollowActionButton
                        currentUserId={currentUserId}
                        targetUser={author}
                        follows={follows}
                        isLocalPreview={isLocalPreview}
                        size="sm"
                        onFollowUpserted={onFollowUpserted}
                        onFollowRemoved={onFollowRemoved}
                        onNotify={onNotify}
                      />
                    )}

                  <button
                    type="button"
                    aria-label={videoMuted ? 'Unmute video' : 'Mute video'}
                    onClick={() => setVideoMuted((m) => !m)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs hover:bg-black/70 cursor-pointer"
                  >
                    {videoMuted ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    data-testid="video-fullscreen-btn"
                    aria-label="Open full-screen video"
                    onClick={() => {
                      inlineVideoRef.current?.pause();
                      setFullScreenVideoUrl(mediaItems[0].url);
                    }}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs hover:bg-black/70 cursor-pointer"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </button>

                  {renderOverflowMenu(true)}
                </div>
              </div>

              {/* Center Play Button (when paused & not ended) */}
              {!videoPlaying && !videoEnded && (
                <button
                  type="button"
                  data-testid="video-play-btn"
                  aria-label="Play video"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleInlineVideoPlay();
                  }}
                  className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 inline-flex h-16 w-16 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white shadow-xl backdrop-blur-sm transition hover:scale-105 cursor-pointer"
                >
                  <Play className="ml-0.5 h-7 w-7 fill-white" />
                </button>
              )}

              {/* End State: Watch Again Button */}
              {videoEnded && (
                <button
                  type="button"
                  data-testid="video-watch-again-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleWatchAgainInline();
                  }}
                  className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/25 bg-black/75 px-5 text-xs font-extrabold text-white shadow-2xl backdrop-blur-md transition hover:bg-black/90 active:scale-95 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Watch Again</span>
                </button>
              )}

              {/* Transient double-tap center heart burst */}
              {doubleTapBurstKey > 0 && (
                <span
                  key={doubleTapBurstKey}
                  aria-hidden
                  className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
                >
                  <Heart className="h-20 w-20 animate-cc-heart-burst fill-white text-white drop-shadow-2xl" />
                </span>
              )}
            </div>
          )}

          {/* Below Media: Dots (if carousel) -> Action Bar -> Likes -> Caption -> Comments -> Timestamp */}
          <div className="space-y-2 px-3.5 pb-3.5 pt-2.5">
            {mediaItems.length >= 2 && (
              <div
                data-testid="carousel-dots"
                className="flex items-center justify-center gap-1.5 pb-0.5"
              >
                {mediaItems.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Go to slide ${idx + 1}`}
                    onClick={() => scrollCarouselTo(idx)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === activeSlide
                        ? 'w-4 bg-[var(--text)]'
                        : 'w-1.5 bg-[var(--text-muted)]/40'
                    }`}
                  />
                ))}
              </div>
            )}

            {renderInstagramActionBar()}

            <p className="text-xs font-extrabold tabular-nums text-[var(--text)]">
              {likes.length} {likes.length === 1 ? 'like' : 'likes'}
            </p>

            {editingPost ? (
              <form
                onSubmit={(e) => void handleSaveEdit(e)}
                className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3"
              >
                <textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  rows={3}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingPost(false)}
                    className="min-h-[34px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="min-h-[34px] rounded-xl bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-contrast)] cursor-pointer"
                  >
                    {savingEdit ? 'Saving…' : 'Save'}
                  </button>
                </div>
              </form>
            ) : (
              post.content && (
                <p className="whitespace-pre-wrap break-words text-sm leading-snug text-[var(--text)]">
                  <button
                    type="button"
                    onClick={() => onSelectMention(authorUsername)}
                    className="mr-1.5 inline font-extrabold text-[var(--text)] hover:underline cursor-pointer"
                  >
                    @{authorUsername}
                  </button>
                  {renderRichContent(post.content)}
                </p>
              )
            )}

            {comments.length > 0 && !commentsOpen && (
              <button
                type="button"
                onClick={() => setCommentsOpen(true)}
                className="block text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                View {comments.length === 1 ? '1 comment' : `all ${comments.length} comments`}
              </button>
            )}

            <div className="cc-collapse" data-open={commentsOpen}>
              <div>
                <div className="pt-1.5">
                  <PostComments
                    open={commentsOpen}
                    postId={post.id}
                    comments={comments}
                    actions={commentActions}
                    profilesById={profilesById}
                    currentUserId={currentUserId}
                    currentUsername={currentUsername}
                    viewerIsStaff={viewerIsStaff}
                    nowMs={nowMs}
                    onSelectMention={onSelectMention}
                    renderContent={renderRichContent}
                    onNotify={onNotify}
                  />
                </div>
              </div>
            </div>

            <p className="text-[11px] font-medium text-[var(--text-muted)]">
              {formatRelativeTime(post.created_at, nowMs)}
            </p>
          </div>
        </div>
      ) : (
        /* ===================================================================
           TEXT & STRUCTURED CITY CARDS (Poll, Meetup, Referral, Squad, Food, Voice, GIF, File)
           =================================================================== */
        <>
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => onSelectMention(authorUsername)}
                className="shrink-0 cursor-pointer"
              >
                <UserAvatar
                  avatarUrl={authorAvatarUrl}
                  avatarIcon={authorIcon}
                  username={authorUsername}
                  size="md"
                />
              </button>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectMention(authorUsername)}
                    className="truncate text-sm font-bold text-[var(--text)] hover:text-[var(--accent-text)] cursor-pointer"
                  >
                    @{authorUsername}
                  </button>

                  {authorRoleMeta && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${authorRoleMeta.badgeClass}`}
                    >
                      <span>{authorRoleMeta.emoji}</span>
                      <span>{authorRoleMeta.label}</span>
                    </span>
                  )}

                  {post.visibility === 'private' && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-muted)]">
                      <Lock className="h-2.5 w-2.5" />
                      <span>Following</span>
                    </span>
                  )}

                  {post.is_pinned && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-text)]">
                      <Pin className="h-2.5 w-2.5" />
                      <span>Pinned</span>
                    </span>
                  )}
                </div>

                <p className="text-xs text-[var(--text-muted)]">
                  {formatRelativeTime(post.created_at, nowMs)}
                </p>
              </div>
            </div>

            {renderOverflowMenu(false)}
          </div>

          {editingPost ? (
            <form
              onSubmit={(e) => void handleSaveEdit(e)}
              className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3"
            >
              <textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                rows={3}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setEditVisibility('public')}
                    className={`min-h-[32px] rounded-lg px-2.5 font-semibold cursor-pointer ${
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
                    className={`min-h-[32px] rounded-lg px-2.5 font-semibold cursor-pointer ${
                      editVisibility === 'private'
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    Following
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingPost(false)}
                    className="min-h-[34px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="min-h-[34px] rounded-xl bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-contrast)] cursor-pointer"
                  >
                    {savingEdit ? 'Saving…' : 'Save'}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            post.content && (
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text)]">
                {renderRichContent(post.content)}
              </p>
            )
          )}

          {post.post_type === 'voice' && post.media_url && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5 text-[var(--accent-text)]">
                  <Mic className="h-3.5 w-3.5" />
                  <span>Voice Note</span>
                </span>
                {post.payload.duration_sec && (
                  <span>{post.payload.duration_sec}s</span>
                )}
              </div>
              <audio controls src={post.media_url} className="h-10 w-full" />
            </div>
          )}

          {post.post_type === 'gif' && post.media_url && (
            <div
              onClick={handleMediaTapForDoubleLike}
              className="relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-2)]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={post.media_url}
                alt={post.payload.gif_label || 'GIF'}
                className="max-h-72 w-full object-contain"
              />
            </div>
          )}

          {post.post_type === 'poll' &&
            Array.isArray(post.payload.options) && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3.5 space-y-2.5">
                {post.payload.question && (
                  <p className="text-sm font-bold text-[var(--text)]">
                    {post.payload.question}
                  </p>
                )}
                <div className="space-y-2">
                  {post.payload.options.map((opt, idx) => {
                    const count = pollVotes.filter(
                      (v) => v.option_index === idx
                    ).length;
                    const pct =
                      totalPollVotes > 0
                        ? Math.round((count / totalPollVotes) * 100)
                        : 0;
                    const chosen = myPollVote?.option_index === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => void handleVotePoll(idx)}
                        className={`relative flex min-h-[42px] w-full items-center justify-between overflow-hidden rounded-xl border px-3.5 py-2 text-left text-xs font-semibold transition cursor-pointer ${
                          chosen
                            ? 'border-[var(--accent)] bg-[var(--surface)] text-[var(--text)]'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]/60'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          style={{ transform: `scaleX(${pct / 100})` }}
                          className="pointer-events-none absolute inset-0 origin-left bg-[var(--accent-soft)] transition-transform"
                        />
                        <span className="relative flex items-center gap-1.5">
                          {chosen && (
                            <Check className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                          )}
                          <span>{opt}</span>
                        </span>
                        <span className="relative text-[var(--text-muted)]">
                          {pct}% ({count})
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {totalPollVotes} {totalPollVotes === 1 ? 'vote' : 'votes'}{' '}
                  &middot; Tap an option to vote
                </p>
              </div>
            )}

          {post.post_type === 'meetup' && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4 space-y-3">
              <div>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-[var(--accent-text)]">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>City meetup</span>
                </span>
                <h3 className="mt-1 text-base font-bold text-[var(--text)]">
                  {post.payload.title || 'Community Meetup'}
                </h3>
              </div>

              <div className="flex flex-wrap gap-3 text-xs text-[var(--text-muted)]">
                {post.payload.when && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>{post.payload.when}</span>
                  </span>
                )}
                {post.payload.venue && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>{post.payload.venue}</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleRsvp('going')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition cursor-pointer ${
                    myRsvp?.status === 'going'
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Going ({goingCount})</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleToggleRsvp('interested')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition cursor-pointer ${
                    myRsvp?.status === 'interested'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
                  }`}
                >
                  <span>Interested ({interestedCount})</span>
                </button>
              </div>
            </div>
          )}

          {post.post_type === 'referral' && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4 space-y-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-[var(--accent-text)]">
                <Briefcase className="h-3.5 w-3.5" />
                <span>Job Referral</span>
              </span>
              <h3 className="text-base font-bold text-[var(--text)]">
                {post.payload.role_title} &middot; {post.payload.company}
              </h3>
              <div className="flex flex-wrap gap-2 pt-1">
                {post.payload.work_mode && (
                  <span className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text)]">
                    {post.payload.work_mode}
                  </span>
                )}
                {post.payload.experience && (
                  <span className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-muted)]">
                    Exp: {post.payload.experience}
                  </span>
                )}
              </div>
            </div>
          )}

          {post.post_type === 'lfg' && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-[var(--accent-text)]">
                    <Gamepad2 className="h-3.5 w-3.5" />
                    <span>Gaming Squad (LFG)</span>
                  </span>
                  <h3 className="mt-0.5 text-base font-bold text-[var(--text)]">
                    {post.payload.game || 'Gaming Session'}
                  </h3>
                </div>

                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-text)]">
                  <Users className="h-3.5 w-3.5" />
                  <span>
                    {squadMembers.length}/{post.payload.max_slots ?? 5} slots
                  </span>
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[var(--text-muted)]">
                  Mode: {post.payload.rank_mode || 'Casual'}
                </span>
                <button
                  type="button"
                  onClick={() => void handleToggleSquad()}
                  className={`min-h-[38px] rounded-xl px-3.5 text-xs font-bold transition cursor-pointer ${
                    joinedSquad
                      ? 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                      : 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                  }`}
                >
                  {joinedSquad ? 'Leave Squad' : 'Join Squad'}
                </button>
              </div>
            </div>
          )}

          {post.post_type === 'food' && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-[var(--accent-text)]">
                  <Utensils className="h-3.5 w-3.5" />
                  <span>Food Spot Pick</span>
                </span>
                {post.payload.price_tier && (
                  <span className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-xs font-bold text-[var(--text)]">
                    {post.payload.price_tier}
                  </span>
                )}
              </div>
              <h3 className="text-base font-bold text-[var(--text)]">
                {post.payload.spot_name}
              </h3>
              {post.payload.dish_name && (
                <p className="text-xs text-[var(--text-muted)]">
                  Must-try:{' '}
                  <strong className="text-[var(--text)]">
                    {post.payload.dish_name}
                  </strong>
                </p>
              )}
              <div className="flex items-center gap-0.5 pt-0.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`h-4 w-4 ${
                      s <= (post.payload.rating ?? 5)
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-[var(--text-muted)]'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {post.post_type === 'file' && post.media_url && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[var(--text)]">
                  {post.payload.file_name || 'Shared file'}
                </p>
                {typeof post.payload.file_size_bytes === 'number' && (
                  <p className="text-xs text-[var(--text-muted)]">
                    {formatBytes(post.payload.file_size_bytes)}
                  </p>
                )}
              </div>
              <a
                href={post.media_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-3.5 text-xs font-bold text-[var(--accent-text)] hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Open</span>
              </a>
            </div>
          )}

          {post.hashtags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {post.hashtags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSelectHashtag(tag)}
                  className="max-w-full truncate rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent-text)] hover:opacity-90 cursor-pointer"
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}

          <div className="border-t border-[var(--border)] pt-2.5 space-y-1.5">
            {renderInstagramActionBar()}
            <p className="text-xs font-extrabold tabular-nums text-[var(--text)]">
              {likes.length} {likes.length === 1 ? 'like' : 'likes'}
            </p>
          </div>

          <div className="cc-collapse" data-open={commentsOpen}>
            <div>
              <PostComments
                open={commentsOpen}
                postId={post.id}
                comments={comments}
                actions={commentActions}
                profilesById={profilesById}
                currentUserId={currentUserId}
                currentUsername={currentUsername}
                viewerIsStaff={viewerIsStaff}
                nowMs={nowMs}
                onSelectMention={onSelectMention}
                renderContent={renderRichContent}
                onNotify={onNotify}
              />
            </div>
          </div>
        </>
      )}

      {/* Portaled Full-Screen Video Viewer & Delete / Report / Block Modals (strict scroll lock via Motion) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <>
            <Motion kind="screen" scrollLock>
              {fullScreenVideoUrl && (
                <FullScreenVideoViewer
                  open
                  videoUrl={fullScreenVideoUrl}
                  post={post}
                  author={author}
                  authorUsername={authorUsername}
                  isOwnPost={isOwnPost}
                  viewerIsStaff={viewerIsStaff}
                  currentUserId={currentUserId}
                  currentUsername={currentUsername}
                  profilesById={profilesById}
                  follows={follows}
                  isLiked={isLiked}
                  likesCount={likes.length}
                  comments={comments}
                  bookmarked={bookmarked}
                  nowMs={nowMs}
                  isLocalPreview={isLocalPreview}
                  commentActions={commentActions}
                  renderRichContent={renderRichContent}
                  onSelectMention={onSelectMention}
                  onToggleLike={() => void handleToggleLike()}
                  onShare={() => void handleSharePost()}
                  onToggleBookmark={handleToggleBookmark}
                  onFollowUpserted={onFollowUpserted}
                  onFollowRemoved={onFollowRemoved}
                  onNotify={onNotify}
                  onClose={() => setFullScreenVideoUrl(null)}
                />
              )}
            </Motion>

            <Motion kind="modal">
              {confirmDeleteModal && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Delete post confirmation"
                  onClick={() => setConfirmDeleteModal(false)}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-[var(--text)] shadow-xl space-y-4"
                  >
                    <h3 className="text-base font-bold">Delete this post?</h3>
                    <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                      This post and its comments will be permanently removed
                      from CityCircle.
                    </p>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteModal(false)}
                        className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={deletingPost}
                        onClick={() => void handleConfirmDeletePost()}
                        className="min-h-[40px] rounded-xl bg-rose-600 px-4 text-xs font-bold text-white disabled:opacity-60 cursor-pointer"
                      >
                        {deletingPost ? 'Deleting…' : 'Delete Post'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </Motion>

            <Motion kind="modal">
              {reportModalOpen && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={`Report post by @${authorUsername}`}
                  onClick={() => setReportModalOpen(false)}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
                >
                  <form
                    onClick={(e) => e.stopPropagation()}
                    onSubmit={(e) => void handleSubmitReport(e)}
                    className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-[var(--text)] shadow-xl space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold">
                        Report post by @{authorUsername}
                      </h3>
                      <button
                        type="button"
                        aria-label="Close report modal"
                        onClick={() => setReportModalOpen(false)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="space-y-2">
                      {REPORT_REASONS.map((r) => (
                        <label
                          key={r}
                          className={`flex min-h-[40px] items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer ${
                            reportReason === r
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                              : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="report-reason"
                            value={r}
                            checked={reportReason === r}
                            onChange={() => setReportReason(r)}
                          />
                          <span>{r}</span>
                        </label>
                      ))}
                    </div>

                    <textarea
                      value={reportDetails}
                      onChange={(e) => setReportDetails(e.target.value)}
                      rows={2}
                      placeholder="Optional context for moderators…"
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    />

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReportModalOpen(false)}
                        className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={submittingReport}
                        className="min-h-[40px] rounded-xl bg-[var(--accent)] px-4 text-xs font-bold text-[var(--accent-contrast)] disabled:opacity-60 cursor-pointer"
                      >
                        {submittingReport ? 'Submitting…' : 'Submit Report'}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </Motion>

            <Motion kind="modal">
              {blockModalOpen && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={`Block @${authorUsername}`}
                  onClick={() => setBlockModalOpen(false)}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-[var(--text)] shadow-xl space-y-4"
                  >
                    <h3 className="text-base font-bold">
                      Block @{authorUsername}?
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                      @{authorUsername}&apos;s posts, comments, stories, and
                      direct messages will be hidden immediately.
                    </p>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setBlockModalOpen(false)}
                        className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={blockingUser}
                        onClick={() => void handleConfirmBlock()}
                        className="min-h-[40px] rounded-xl bg-rose-600 px-4 text-xs font-bold text-white disabled:opacity-60 cursor-pointer"
                      >
                        {blockingUser ? 'Blocking…' : `Block @${authorUsername}`}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </Motion>
          </>,
          document.body
        )}
    </article>
  );
}
