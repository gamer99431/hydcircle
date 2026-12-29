'use client';

import { useMemo, useState } from 'react';
import { Edit3, Lock, Pin, Settings, Sparkles, Trash2 } from 'lucide-react';
import FollowListModal from '@/components/FollowListModal';
import UserAvatar from '@/components/UserAvatar';
import { INTERESTS, PRESENCE_OPTIONS } from '@/lib/constants';
import {
  extractHashtags,
  extractMentions,
  formatRelativeTime,
} from '@/lib/feed-utils';
import { deriveFollowSets } from '@/lib/follows';
import { supabase } from '@/lib/supabase';
import { useAppBackLayer } from '@/lib/use-app-history';
import type {
  Follow,
  Post,
  PostVisibility,
  Profile,
  PublicProfile,
} from '@/lib/types';

type PostsFilter = 'all' | 'public' | 'private' | 'pinned';

interface ProfileOverviewProps {
  profile: Profile;
  posts: Post[];
  follows: Follow[];
  blockedIds?: string[];
  profilesById?: Record<string, PublicProfile>;
  nowMs: number;
  isLocalPreview?: boolean;
  onEditProfile: () => void;
  onOpenSettings: () => void;
  onPostUpdated: (updated: Post) => void;
  onPostDeleted: (postId: string) => void;
  onFollowUpserted: (follow: Follow) => void;
  onFollowRemoved: (followId: string) => void;
  onOpenUserPopup?: (userId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const POST_FILTERS: readonly { id: PostsFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'public', label: 'Public' },
  { id: 'private', label: 'Following' },
  { id: 'pinned', label: 'Pinned' },
];

export default function ProfileOverview({
  profile,
  posts,
  follows,
  blockedIds = [],
  profilesById = {},
  nowMs,
  isLocalPreview = false,
  onEditProfile,
  onOpenSettings,
  onPostUpdated,
  onPostDeleted,
  onFollowUpserted,
  onFollowRemoved,
  onOpenUserPopup,
  onNotify,
}: ProfileOverviewProps) {
  const [postsFilter, setPostsFilter] = useState<PostsFilter>('all');
  const [listModalMode, setListModalMode] = useState<
    'followers' | 'following' | null
  >(null);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editVisibility, setEditVisibility] =
    useState<PostVisibility>('public');
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(
    null
  );

  useAppBackLayer({
    kind: 'profile-post-delete-confirm',
    active: Boolean(confirmDeletePostId),
    onClose: () => setConfirmDeletePostId(null),
  });

  const blockedSet = useMemo(() => new Set(blockedIds), [blockedIds]);
  const { acceptedFollowerIds, acceptedFollowingIds } = useMemo(
    () => deriveFollowSets(follows, profile.id, blockedSet),
    [blockedSet, follows, profile.id]
  );

  const totalOwnPostsCount = useMemo(
    () => posts.filter((post) => post.author_id === profile.id).length,
    [posts, profile.id]
  );

  const presenceOption =
    PRESENCE_OPTIONS.find((option) => option.id === profile.presence) ??
    PRESENCE_OPTIONS[2];

  const selectedInterests = useMemo(
    () => INTERESTS.filter((item) => profile.interests?.includes(item.id)),
    [profile.interests]
  );

  const myPosts = useMemo(() => {
    return posts
      .filter((post) => {
        if (post.author_id !== profile.id) return false;
        if (postsFilter === 'public') return post.visibility === 'public';
        if (postsFilter === 'private') return post.visibility === 'private';
        if (postsFilter === 'pinned') return post.is_pinned;
        return true;
      })
      .sort((a, b) => {
        if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
        return Date.parse(b.created_at) - Date.parse(a.created_at);
      });
  }, [posts, postsFilter, profile.id]);

  async function handleTogglePinPost(post: Post) {
    const nextPinned = !post.is_pinned;
    onPostUpdated({ ...post, is_pinned: nextPinned });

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

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <h1 className="truncate text-lg font-extrabold tracking-tight text-white">
            @{profile.username}
          </h1>
          {profile.is_private && (
            <Lock
              aria-label="Private account"
              className="h-4 w-4 shrink-0 text-zinc-400"
            />
          )}
        </div>
        <button
          type="button"
          aria-label="Open settings"
          onClick={onOpenSettings}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-zinc-200 transition hover:border-white/25 hover:bg-white/[0.08] hover:text-white cursor-pointer"
        >
          <Settings className="h-5 w-5" />
        </button>
      </header>

      {/* Identity, Instagram Counters & About */}
      <section className="flex flex-col items-center text-center">
        <div className="relative">
          <UserAvatar
            avatarUrl={profile.avatar_url}
            avatarIcon={profile.avatar_icon}
            username={profile.username}
            size="xl"
            className="ring-2 ring-white/10"
          />
          <span
            title={presenceOption.label}
            className={`absolute bottom-0.5 right-0.5 h-4 w-4 rounded-full ring-2 ring-black ${presenceOption.dotClass}`}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <h2 className="text-xl font-extrabold tracking-tight text-white">
            @{profile.username}
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[11px] font-bold leading-none text-zinc-200">
            <span
              className={`h-1.5 w-1.5 rounded-full ${presenceOption.dotClass}`}
            />
            <span>{presenceOption.label}</span>
          </span>
        </div>

        {/* Instagram 3-Column Counters: Posts · Followers · Following */}
        <div className="mt-4 grid w-full max-w-xs grid-cols-3 divide-x divide-white/10 rounded-2xl border border-white/10 bg-[#060606] py-2.5">
          <div className="flex flex-col items-center px-2">
            <span className="text-base font-extrabold text-white">
              {totalOwnPostsCount}
            </span>
            <span className="text-[11px] font-medium text-zinc-400">posts</span>
          </div>
          <button
            type="button"
            onClick={() => setListModalMode('followers')}
            className="flex flex-col items-center px-2 transition hover:opacity-80 cursor-pointer"
          >
            <span className="text-base font-extrabold text-white">
              {acceptedFollowerIds.size}
            </span>
            <span className="text-[11px] font-medium text-zinc-400">
              followers
            </span>
          </button>
          <button
            type="button"
            onClick={() => setListModalMode('following')}
            className="flex flex-col items-center px-2 transition hover:opacity-80 cursor-pointer"
          >
            <span className="text-base font-extrabold text-white">
              {acceptedFollowingIds.size}
            </span>
            <span className="text-[11px] font-medium text-zinc-400">
              following
            </span>
          </button>
        </div>

        <div className="mt-2.5 max-w-sm">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">
            About
          </p>
          <p className="mt-1 text-sm leading-relaxed text-zinc-300">
            {profile.bio || 'No bio yet.'}
          </p>
        </div>

        {profile.status_text && (
          <div className="mt-3 inline-flex max-w-full items-start gap-2 rounded-full border border-white/12 bg-white/[0.06] px-3.5 py-1.5 text-left text-xs leading-relaxed text-white">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-300" />
            <span className="min-w-0 break-words">
              <span className="font-bold text-zinc-400">
                Up For It Today:
              </span>{' '}
              <span className="font-semibold text-white">
                {profile.status_text}
              </span>
            </span>
          </div>
        )}

        {selectedInterests.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
            {selectedInterests.map((item) => (
              <span
                key={item.id}
                className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-zinc-300"
              >
                <span>{item.emoji}</span>
                <span>{item.label}</span>
              </span>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={onEditProfile}
          className="mt-5 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-black px-4 text-sm font-bold text-white transition hover:border-white/30 hover:bg-white/[0.04] active:scale-[0.99] cursor-pointer"
        >
          <Edit3 className="h-4 w-4" />
          <span>Edit Profile</span>
        </button>
      </section>

      {/* Posts */}
      <section className="space-y-3">
        <div
          role="tablist"
          aria-label="Profile posts"
          className="grid grid-cols-4 border-b border-white/10"
        >
          {POST_FILTERS.map((filter) => {
            const active = postsFilter === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPostsFilter(filter.id)}
                className={`relative min-h-[42px] pb-2 text-xs font-bold transition sm:text-sm cursor-pointer ${
                  active
                    ? 'text-white'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {filter.label}
                {active && (
                  <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-white" />
                )}
              </button>
            );
          })}
        </div>

        {myPosts.length === 0 ? (
          <p className="rounded-2xl border border-white/10 bg-black py-8 text-center text-xs text-zinc-500">
            No posts in this filter yet.
          </p>
        ) : (
          <div className="space-y-3">
            {myPosts.map((post) => {
              const isEditing = editingPostId === post.id;
              return (
                <article
                  key={post.id}
                  className="space-y-3 rounded-2xl border border-white/10 bg-[#060606] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-bold text-white">
                        {post.visibility === 'private' ? 'Following' : 'Public'}
                      </span>
                      {post.is_pinned && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black px-2 py-0.5 font-bold text-white">
                          <Pin className="h-3 w-3" />
                          <span>Pinned</span>
                        </span>
                      )}
                      <span className="text-zinc-500">
                        {formatRelativeTime(post.created_at, nowMs)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleTogglePinPost(post)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/10 bg-black px-2.5 text-xs font-bold text-white transition hover:border-white/25 cursor-pointer"
                      >
                        <Pin className="h-3.5 w-3.5" />
                        <span>{post.is_pinned ? 'Unpin' : 'Pin'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingPostId(post.id);
                          setEditContent(post.content);
                          setEditVisibility(post.visibility);
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/10 bg-black px-2.5 text-xs font-bold text-white transition hover:border-white/25 cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfirmDeletePostId(post.id)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 text-xs font-bold text-rose-400 transition hover:border-rose-500/50 cursor-pointer"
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
                        className="w-full rounded-xl border border-white/10 bg-black p-3 text-xs text-white outline-none focus:border-white/35 sm:text-sm"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex rounded-xl border border-white/10 bg-black p-0.5 text-xs">
                          <button
                            type="button"
                            onClick={() => setEditVisibility('public')}
                            className={`min-h-[32px] rounded-lg px-2.5 font-bold cursor-pointer ${
                              editVisibility === 'public'
                                ? 'bg-white text-black'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            Public
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditVisibility('private')}
                            className={`min-h-[32px] rounded-lg px-2.5 font-bold cursor-pointer ${
                              editVisibility === 'private'
                                ? 'bg-white text-black'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            Following
                          </button>
                        </div>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingPostId(null)}
                            className="min-h-[34px] rounded-xl border border-white/10 bg-black px-3 text-xs font-semibold text-zinc-400 transition hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSavePostEdit(post)}
                            className="min-h-[34px] rounded-xl bg-white px-3.5 text-xs font-bold text-black transition hover:bg-zinc-200 cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-zinc-200 sm:text-sm">
                      {post.content || `(${post.post_type} post)`}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {listModalMode && (
        <FollowListModal
          mode={listModalMode}
          targetUser={profile}
          currentUserId={profile.id}
          follows={follows}
          profilesById={profilesById}
          blockedIds={blockedSet}
          isLocalPreview={isLocalPreview}
          onClose={() => setListModalMode(null)}
          onFollowUpserted={onFollowUpserted}
          onFollowRemoved={onFollowRemoved}
          onOpenUserPopup={onOpenUserPopup}
          onNotify={onNotify}
        />
      )}

      {/* In-Page Confirm Delete Own Post Modal */}
      {confirmDeletePostId && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmDeletePostId(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-white/12 bg-[#060606] p-5 shadow-xl"
          >
            <h3 className="text-base font-extrabold text-white">
              Delete your post?
            </h3>
            <p className="text-xs leading-relaxed text-zinc-400">
              This post and its replies will be permanently deleted.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeletePostId(null)}
                className="min-h-[40px] rounded-xl border border-white/10 bg-black px-4 text-xs font-semibold text-white transition hover:border-white/25 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleConfirmDeleteOwnPost(confirmDeletePostId)
                }
                className="min-h-[40px] rounded-xl bg-rose-600 px-4 text-xs font-bold text-white transition hover:bg-rose-500 cursor-pointer"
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
