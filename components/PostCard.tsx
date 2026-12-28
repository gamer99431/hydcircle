'use client';

import { useEffect, useState } from 'react';
import {
  Bookmark,
  Briefcase,
  Calendar,
  Check,
  Download,
  Edit3,
  Flag,
  Forward,
  Gamepad2,
  Lock,
  MapPin,
  MessageCircle,
  Mic,
  MoreHorizontal,
  Pin,
  Send,
  ShieldBan,
  Sparkles,
  Star,
  ThumbsUp,
  Trash2,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import {
  extractHashtags,
  extractMentions,
  formatRelativeTime,
  STARTER_GIFS,
  tokenizeRichText,
} from '@/lib/feed-utils';
import { formatBytes } from '@/lib/media';
import { getRoleMeta, isStaffRole } from '@/lib/rbac';
import { supabase } from '@/lib/supabase';
import type {
  Comment,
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
  onCommentAdded: (comment: Comment) => void;
  onCommentUpdated: (comment: Comment) => void;
  onCommentDeleted: (commentId: string) => void;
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
  try {
    const saved = JSON.parse(window.localStorage.getItem('hydcircle_bookmarks') ?? '[]');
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
  nowMs,
  isLocalPreview = false,
  onSelectHashtag,
  onSelectMention,
  onPostUpdated,
  onPostDeleted,
  onLikeToggled,
  onPollVoted,
  onMeetupRsvped,
  onCommentAdded,
  onCommentUpdated,
  onCommentDeleted,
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

  function handleToggleBookmark() {
    const next = !bookmarked;
    const saved = new Set(readBookmarks());
    if (next) saved.add(post.id);
    else saved.delete(post.id);
    try {
      window.localStorage.setItem('hydcircle_bookmarks', JSON.stringify([...saved]));
    } catch {
      onNotify('Could not update bookmarks on this device.', 'error');
      return;
    }
    setBookmarked(next);
    onNotify(next ? 'Post saved to bookmarks' : 'Removed from bookmarks', 'info');
  }

  async function handleSharePost() {
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?post=${encodeURIComponent(post.id)}`
        : '';
    const shareText = post.content
      ? post.content.slice(0, 120)
      : 'Check out this post on HydCircle';
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: 'HydCircle',
          text: shareText,
          url: shareUrl,
        });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard && shareUrl) {
        await navigator.clipboard.writeText(shareUrl);
        onNotify('Post link copied!', 'success');
        return;
      }
    } catch {
      // user cancelled share sheet or clipboard blocked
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
    if (!confirmDeleteModal && !reportModalOpen && !blockModalOpen && !menuOpen) {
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

  // Comment composer & edit/delete state
  const [commentText, setCommentText] = useState('');
  const [commentGifPicker, setCommentGifPicker] = useState(false);
  const [commentGifUrl, setCommentGifUrl] = useState<string | null>(null);
  const [customCommentGif, setCustomCommentGif] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState<
    string | null
  >(null);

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
            className="font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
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
            className="font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
          >
            {tok.raw}
          </button>
        );
      }
      return <span key={idx}>{tok.raw}</span>;
    });
  }

  async function handleToggleLike() {
    const nextLiked = !isLiked;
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
      onNotify('Report submitted to HydCircle moderators.', 'success');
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
    onNotify('Report submitted to HydCircle moderators.', 'success');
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

  async function handleSendComment(e: React.FormEvent) {
    e.preventDefault();
    const clean = commentText.trim();
    if (!clean && !commentGifUrl) return;

    const nowIso = new Date().toISOString();
    if (isLocalPreview) {
      onCommentAdded({
        id: `local-comment-${Date.now()}`,
        post_id: post.id,
        author_id: currentUserId,
        content: clean,
        gif_url: commentGifUrl,
        created_at: nowIso,
        updated_at: nowIso,
      });
      setCommentText('');
      setCommentGifUrl(null);
      setCommentGifPicker(false);
      return;
    }

    setSendingComment(true);
    const { data, error } = await supabase
      .from('comments')
      .insert({
        post_id: post.id,
        author_id: currentUserId,
        content: clean,
        gif_url: commentGifUrl,
      })
      .select('*')
      .single();
    setSendingComment(false);

    if (error || !data) {
      onNotify(error?.message || 'Failed to add reply.', 'error');
      return;
    }

    onCommentAdded(data as Comment);
    setCommentText('');
    setCommentGifUrl(null);
    setCommentGifPicker(false);
  }

  async function handleSaveCommentEdit(comment: Comment) {
    const clean = editingCommentText.trim();
    if (!clean && !comment.gif_url) {
      onNotify('Comment cannot be empty.', 'error');
      return;
    }

    if (isLocalPreview) {
      onCommentUpdated({
        ...comment,
        content: clean,
        updated_at: new Date().toISOString(),
      });
      setEditingCommentId(null);
      return;
    }

    const { data, error } = await supabase
      .from('comments')
      .update({ content: clean })
      .eq('id', comment.id)
      .select('*')
      .single();

    if (error || !data) {
      onNotify(error?.message || 'Could not update comment.', 'error');
      return;
    }

    onCommentUpdated(data as Comment);
    setEditingCommentId(null);
  }

  async function handleDeleteComment(commentId: string) {
    if (isLocalPreview) {
      onCommentDeleted(commentId);
      setConfirmDeleteCommentId(null);
      return;
    }

    const { error } = await supabase
      .from('comments')
      .delete()
      .eq('id', commentId);

    if (error) {
      onNotify(error.message, 'error');
      return;
    }

    onCommentDeleted(commentId);
    setConfirmDeleteCommentId(null);
  }

  const totalPollVotes = pollVotes.length;
  const squadMembers = Array.isArray(post.payload.squad_user_ids)
    ? post.payload.squad_user_ids
    : [post.author_id];
  const joinedSquad = squadMembers.includes(currentUserId);

  return (
    <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs space-y-3.5">
      {/* Header: Public @username, badges, timestamp, overflow menu */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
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
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-[var(--success)]">
                  <Lock className="h-2.5 w-2.5" />
                  <span>Friends</span>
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

        {/* Overflow Menu */}
        <div className="relative">
          <button
            type="button"
            aria-label="Post actions"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-transparent text-[var(--text-muted)] hover:border-[var(--border)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-10 z-20 w-48 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-lg">
              {(isOwnPost || viewerIsStaff) && (
                <button
                  type="button"
                  onClick={() => void handleTogglePin()}
                  className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-3 text-left text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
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
                  className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-3 text-left text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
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
                  className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-3 text-left text-xs font-semibold text-[var(--danger)] hover:bg-rose-500/10 cursor-pointer"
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
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-3 text-left text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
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
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-3 text-left text-xs font-semibold text-[var(--danger)] hover:bg-rose-500/10 cursor-pointer"
                  >
                    <ShieldBan className="h-3.5 w-3.5" />
                    <span>Block @{authorUsername}</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Inline Edit Mode vs Rendered Content */}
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
                Friends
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

      {/* Rich Post Type Renderers */}
      {post.post_type === 'image' && post.media_url && (
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-2)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={post.media_url}
            alt="Post attachment"
            className="max-h-[440px] w-full object-contain"
          />
        </div>
      )}

      {post.post_type === 'video' && post.media_url && (
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-black">
          <video
            src={post.media_url}
            controls
            playsInline
            preload="metadata"
            className="max-h-[440px] w-full object-contain"
          />
        </div>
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
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-2)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={post.media_url}
            alt={post.payload.gif_label || 'GIF'}
            className="max-h-72 w-full object-contain"
          />
        </div>
      )}

      {post.post_type === 'poll' && Array.isArray(post.payload.options) && (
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
                    style={{ width: `${pct}%` }}
                    className="pointer-events-none absolute inset-y-0 left-0 bg-[var(--accent-soft)] transition-all"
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
            {totalPollVotes} {totalPollVotes === 1 ? 'vote' : 'votes'} &middot;
            Tap an option to vote
          </p>
        </div>
      )}

      {post.post_type === 'meetup' && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-[var(--accent-text)]">
                <Calendar className="h-3.5 w-3.5" />
                <span>Hyderabad Meetup</span>
              </span>
              <h3 className="mt-1 text-base font-bold text-[var(--text)]">
                {post.payload.title || 'Community Meetup'}
              </h3>
            </div>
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

      {/* Hashtag chips footer */}
      {post.hashtags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {post.hashtags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onSelectHashtag(tag)}
              className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent-text)] hover:opacity-90 cursor-pointer"
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {/* Option G Action Bar: Thumbs-Up Like + Comment + Forward Share + Bookmark */}
      <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label={isLiked ? 'Unlike post' : 'Like post'}
            onClick={() => void handleToggleLike()}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition cursor-pointer ${
              isLiked
                ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
            }`}
          >
            <ThumbsUp
              className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`}
            />
            <span>{likes.length}</span>
          </button>

          <button
            type="button"
            aria-label="Toggle comments"
            onClick={() => setCommentsOpen((prev) => !prev)}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition cursor-pointer ${
              commentsOpen
                ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
            }`}
          >
            <MessageCircle className="h-4 w-4" />
            <span>{comments.length}</span>
          </button>

          <button
            type="button"
            aria-label="Share post"
            onClick={() => void handleSharePost()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
          >
            <Forward className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark post'}
          onClick={handleToggleBookmark}
          className={`inline-flex min-h-[40px] items-center justify-center rounded-xl px-3 text-xs font-bold transition cursor-pointer ${
            bookmarked
              ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
          }`}
        >
          <Bookmark className={`h-4 w-4 ${bookmarked ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Comments Drawer */}
      {commentsOpen && (
        <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3.5">
          {comments.length === 0 ? (
            <p className="text-center text-xs text-[var(--text-muted)] py-2">
              No comments yet — drop the first reply or a GIF!
            </p>
          ) : (
            <div className="space-y-2.5">
              {comments.map((c) => {
                const cAuthor = profilesById[c.author_id];
                const isOwnComment = c.author_id === currentUserId;
                const cHandle =
                  cAuthor?.username ||
                  (isOwnComment ? currentUsername : 'member');
                const isEditingThis = editingCommentId === c.id;
                const isConfirmingDelete = confirmDeleteCommentId === c.id;

                return (
                  <div
                    key={c.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <UserAvatar
                          avatarUrl={cAuthor?.avatar_url}
                          avatarIcon={cAuthor?.avatar_icon}
                          username={cHandle}
                          size="xs"
                        />
                        <button
                          type="button"
                          onClick={() => onSelectMention(cHandle)}
                          className="truncate text-xs font-bold text-[var(--text)] hover:text-[var(--accent-text)] cursor-pointer"
                        >
                          @{cHandle}
                        </button>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {formatRelativeTime(c.created_at, nowMs)}
                        </span>
                      </div>

                      {(isOwnComment || viewerIsStaff) && !isEditingThis && (
                        <div className="flex items-center gap-1.5">
                          {isOwnComment && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCommentId(c.id);
                                setEditingCommentText(c.content);
                              }}
                              className="text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                            >
                              Edit
                            </button>
                          )}

                          {isConfirmingDelete ? (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteComment(c.id)}
                                className="rounded bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCommentId(null)}
                                className="text-[11px] font-semibold text-[var(--text-muted)] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCommentId(c.id)}
                              className="text-[11px] font-semibold text-[var(--danger)] hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {isEditingThis ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={editingCommentText}
                          onChange={(e) =>
                            setEditingCommentText(e.target.value)
                          }
                          className="min-h-[36px] flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveCommentEdit(c)}
                          className="min-h-[36px] rounded-lg bg-[var(--accent)] px-3 text-xs font-bold text-[var(--accent-contrast)] cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCommentId(null)}
                          className="min-h-[36px] rounded-lg border border-[var(--border)] px-2.5 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        {c.content && (
                          <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--text)]">
                            {renderRichContent(c.content)}
                          </p>
                        )}
                        {c.gif_url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={c.gif_url}
                            alt="Comment GIF"
                            className="mt-1.5 max-h-40 rounded-lg border border-[var(--border)] object-contain"
                          />
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Attached GIF preview for new comment */}
          {commentGifUrl && (
            <div className="relative inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={commentGifUrl}
                alt="Selected GIF"
                className="h-24 rounded-xl border border-[var(--border)] object-contain"
              />
              <button
                type="button"
                aria-label="Remove GIF"
                onClick={() => setCommentGifUrl(null)}
                className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/80 text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Comment GIF Picker */}
          {commentGifPicker && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 space-y-2">
              <div className="grid grid-cols-3 gap-1.5">
                {STARTER_GIFS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setCommentGifUrl(g.url);
                      setCommentGifPicker(false);
                    }}
                    className="overflow-hidden rounded-lg border border-[var(--border)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={g.url}
                      alt={g.label}
                      className="h-14 w-full object-cover"
                    />
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="url"
                  value={customCommentGif}
                  onChange={(e) => setCustomCommentGif(e.target.value)}
                  placeholder="Or paste https://...gif URL"
                  className="min-h-[36px] flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (customCommentGif.trim().startsWith('https://')) {
                      setCommentGifUrl(customCommentGif.trim());
                      setCustomCommentGif('');
                      setCommentGifPicker(false);
                    } else {
                      onNotify('GIF URL must start with https://', 'error');
                    }
                  }}
                  className="min-h-[36px] rounded-lg bg-[var(--accent-soft)] px-2.5 text-xs font-bold text-[var(--accent-text)] cursor-pointer"
                >
                  Attach
                </button>
              </div>
            </div>
          )}

          {/* New Comment Form */}
          <form
            onSubmit={(e) => void handleSendComment(e)}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              title="Add GIF"
              aria-label="Add GIF to comment"
              onClick={() => setCommentGifPicker((prev) => !prev)}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-bold text-[var(--accent-text)] hover:border-[var(--accent)] cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>GIF</span>
            </button>
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Write a reply…"
              className="min-h-[40px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={sendingComment || (!commentText.trim() && !commentGifUrl)}
              aria-label="Send comment"
              className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-contrast)] disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* In-Page Delete Post Modal */}
      {confirmDeleteModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete post confirmation"
          onClick={() => setConfirmDeleteModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl space-y-4"
          >
            <h3 className="text-base font-bold text-[var(--text)]">
              Delete this post?
            </h3>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              This post and its comments will be permanently removed from
              HydCircle.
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

      {/* In-Page Report Post Modal */}
      {reportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Report post by @${authorUsername}`}
          onClick={() => setReportModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleSubmitReport(e)}
            className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text)]">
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

      {/* In-Page Block User Modal */}
      {blockModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Block @${authorUsername}`}
          onClick={() => setBlockModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl space-y-4"
          >
            <h3 className="text-base font-bold text-[var(--text)]">
              Block @{authorUsername}?
            </h3>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              @{authorUsername}&apos;s posts, comments, stories, and direct
              messages will be hidden immediately.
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
    </article>
  );
}
