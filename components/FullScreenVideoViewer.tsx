'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Heart,
  MessageCircle,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DirectMessageNavIcon } from '@/components/circles/CircleCategoryMeta';
import { FollowActionButton } from '@/components/FollowListModal';
import { Motion } from '@/components/Motion';
import PostComments from '@/components/PostComments';
import UserAvatar from '@/components/UserAvatar';
import { useIsPresent } from '@/lib/use-animated-presence';
import { useAppBackLayer } from '@/lib/use-app-history';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import type { CommentActions } from '@/lib/use-feed-comments';
import type { Comment, Follow, Post, PublicProfile } from '@/lib/types';

interface FullScreenVideoViewerProps {
  open: boolean;
  videoUrl: string;
  post: Post;
  author: PublicProfile | undefined;
  authorUsername: string;
  isOwnPost: boolean;
  viewerIsStaff: boolean;
  currentUserId: string;
  currentUsername: string;
  profilesById: Record<string, PublicProfile>;
  follows: readonly Follow[];
  isLiked: boolean;
  likesCount: number;
  comments: Comment[];
  bookmarked: boolean;
  nowMs: number;
  isLocalPreview?: boolean;
  commentActions: CommentActions;
  renderRichContent: (text: string) => ReactNode;
  onSelectMention: (username: string) => void;
  onToggleLike: () => void;
  onShare: () => void;
  onToggleBookmark: () => void;
  onFollowUpserted?: (follow: Follow) => void;
  onFollowRemoved?: (followId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  onClose: () => void;
}

export default function FullScreenVideoViewer({
  open,
  videoUrl,
  post,
  author,
  authorUsername,
  isOwnPost,
  viewerIsStaff,
  currentUserId,
  currentUsername,
  profilesById,
  follows,
  isLiked,
  likesCount,
  comments,
  bookmarked,
  nowMs,
  isLocalPreview = false,
  commentActions,
  renderRichContent,
  onSelectMention,
  onToggleLike,
  onShare,
  onToggleBookmark,
  onFollowUpserted,
  onFollowRemoved,
  onNotify,
  onClose,
}: FullScreenVideoViewerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [muted, setMuted] = useState(false);
  const [ended, setEnded] = useState(false);
  const [paused, setPaused] = useState(false);
  const [heartPopKey, setHeartPopKey] = useState(0);
  const [commentsSheetOpen, setCommentsSheetOpen] = useState(false);

  const present = useIsPresent();
  const active = open && present;

  useBodyScrollLock(active);

  useAppBackLayer({
    kind: 'fullscreen-video-viewer',
    active,
    onClose,
  });

  useAppBackLayer({
    kind: 'fullscreen-video-comments',
    active: active && commentsSheetOpen,
    onClose: () => setCommentsSheetOpen(false),
  });

  useEffect(() => {
    if (!active) return;
    const vid = videoRef.current;
    if (vid) {
      vid.currentTime = 0;
      void vid.play().catch(() => {
        setPaused(true);
      });
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (commentsSheetOpen) setCommentsSheetOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, commentsSheetOpen, onClose]);

  function handleVideoTap() {
    const vid = videoRef.current;
    if (!vid || ended) return;
    if (vid.paused) {
      void vid.play();
      setPaused(false);
    } else {
      vid.pause();
      setPaused(true);
    }
  }

  function handleWatchAgain() {
    const vid = videoRef.current;
    if (!vid) return;
    setEnded(false);
    setPaused(false);
    vid.currentTime = 0;
    void vid.play();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Full-screen video by @${authorUsername}`}
      data-testid="fullscreen-video-viewer"
      className="cc-panel fixed inset-0 z-[70] flex h-[100dvh] w-full flex-col bg-[#000000] text-white select-none"
    >
      {/* Top Bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-black/75 via-black/25 to-transparent px-4 py-3.5 safe-pt">
        <button
          type="button"
          onClick={onClose}
          aria-label="Exit full-screen video"
          data-testid="fullscreen-video-close"
          className="pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-xs transition hover:bg-black/75 cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <span className="text-xs font-extrabold tracking-wide text-white/90">
          CityCircle Video
        </span>
        <span className="w-10" aria-hidden />
      </div>

      {/* Main Video Surface */}
      <div
        onClick={handleVideoTap}
        className="relative flex flex-1 items-center justify-center overflow-hidden bg-black"
      >
        <video
          ref={videoRef}
          src={videoUrl}
          muted={muted}
          playsInline
          onPlay={() => {
            setPaused(false);
            setEnded(false);
          }}
          onPause={() => {
            if (!videoRef.current?.ended) setPaused(true);
          }}
          onEnded={() => {
            setEnded(true);
            setPaused(false);
          }}
          className="h-full w-full max-w-xl object-contain"
        />

        {paused && !ended && (
          <button
            type="button"
            aria-label="Play video"
            onClick={(e) => {
              e.stopPropagation();
              handleVideoTap();
            }}
            className="absolute inline-flex h-16 w-16 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white backdrop-blur-sm transition hover:scale-105 cursor-pointer"
          >
            <Play className="ml-0.5 h-7 w-7 fill-white" />
          </button>
        )}

        {ended && (
          <button
            type="button"
            data-testid="fullscreen-video-watch-again"
            onClick={(e) => {
              e.stopPropagation();
              handleWatchAgain();
            }}
            className="absolute inline-flex min-h-[46px] items-center gap-2 rounded-full border border-white/25 bg-black/75 px-5 text-sm font-extrabold text-white shadow-2xl backdrop-blur-md transition hover:bg-black/90 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Watch Again</span>
          </button>
        )}

        {/* Right Vertical Action Rail */}
        <div
          data-testid="fullscreen-video-rail"
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-24 right-3 z-20 flex flex-col items-center gap-4 safe-pb"
        >
          <button
            type="button"
            aria-label={isLiked ? 'Unlike video' : 'Like video'}
            onClick={() => {
              setHeartPopKey((k) => k + 1);
              onToggleLike();
            }}
            className="flex flex-col items-center gap-1 text-white cursor-pointer"
          >
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/45 backdrop-blur-xs">
              <Heart
                key={heartPopKey}
                className={`h-6 w-6 ${
                  heartPopKey > 0 ? 'animate-cc-heart-pop' : ''
                } ${isLiked ? 'fill-[#EF4444] text-[#EF4444]' : 'text-white'}`}
              />
            </span>
            <span className="text-[11px] font-extrabold tabular-nums">
              {likesCount}
            </span>
          </button>

          <button
            type="button"
            aria-label="Open video comments"
            data-testid="fullscreen-video-comments-btn"
            onClick={() => setCommentsSheetOpen(true)}
            className="flex flex-col items-center gap-1 text-white cursor-pointer"
          >
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/45 backdrop-blur-xs">
              <MessageCircle className="h-6 w-6" />
            </span>
            <span className="text-[11px] font-extrabold tabular-nums">
              {comments.length}
            </span>
          </button>

          <button
            type="button"
            aria-label="Share video"
            onClick={onShare}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs transition active:scale-90 cursor-pointer"
          >
            <DirectMessageNavIcon className="h-5 w-5" />
          </button>

          <button
            type="button"
            aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark video'}
            onClick={onToggleBookmark}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs cursor-pointer"
          >
            <Bookmark
              className={`h-5 w-5 ${bookmarked ? 'fill-white' : ''}`}
            />
          </button>

          <button
            type="button"
            aria-label={muted ? 'Unmute video' : 'Mute video'}
            onClick={() => setMuted((m) => !m)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs cursor-pointer"
          >
            {muted ? (
              <VolumeX className="h-5 w-5" />
            ) : (
              <Volume2 className="h-5 w-5" />
            )}
          </button>
        </div>

        {/* Bottom-Left Author + Follow + Caption */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/35 to-transparent pb-6 pl-4 pr-16 pt-10 safe-pb"
        >
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onSelectMention(authorUsername);
              }}
              className="flex items-center gap-2 text-left cursor-pointer"
            >
              <UserAvatar
                avatarUrl={author?.avatar_url}
                avatarIcon={author?.avatar_icon}
                username={authorUsername}
                size="sm"
              />
              <span className="text-sm font-extrabold text-white">
                @{authorUsername}
              </span>
            </button>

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
          </div>

          {post.content && (
            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-white/90">
              {post.content}
            </p>
          )}
        </div>
      </div>

      {/* Comments Bottom Sheet over Full-Screen Video */}
      <Motion kind="sheet">
        {commentsSheetOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Video comments"
            onClick={() => setCommentsSheetOpen(false)}
            className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-h-[76dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border-t border-[var(--border)] bg-[var(--bg)] p-4 pb-6 text-[var(--text)] safe-pb space-y-3"
            >
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
                <h3 className="text-sm font-extrabold">
                  Comments ({comments.length})
                </h3>
                <button
                  type="button"
                  aria-label="Close comments"
                  onClick={() => setCommentsSheetOpen(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <PostComments
                open
                postId={post.id}
                comments={comments}
                actions={commentActions}
                profilesById={profilesById}
                currentUserId={currentUserId}
                currentUsername={currentUsername}
                viewerIsStaff={viewerIsStaff}
                nowMs={nowMs}
                onSelectMention={(handle) => {
                  setCommentsSheetOpen(false);
                  onClose();
                  onSelectMention(handle);
                }}
                renderContent={renderRichContent}
                onNotify={onNotify}
              />
            </div>
          </div>
        )}
      </Motion>
    </div>
  );
}
