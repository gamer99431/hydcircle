'use client';

import { useState } from 'react';
import {
  MessageSquare,
  Bookmark,
  Pin,
  Pencil,
  Trash2,
  Flag,
  Lock,
  Briefcase,
  Gamepad2,
  Utensils,
  Calendar,
  FolderOpen,
  FileText,
  ChevronDown,
  ChevronUp,
  Send,
  Check,
  X,
  Users,
} from 'lucide-react';
import type {
  Channel,
  Comment,
  GifItem,
  Post,
  PostAttachment,
  PostVisibility,
  Profile,
} from '@/lib/types';
import { CURATED_GIFS, INTERESTS, getInterestMeta, timeAgo } from '@/lib/constants';
import { Avatar } from './Avatar';

interface PostCardProps {
  post: Post;
  author?: Profile;
  channel?: Channel | null;
  currentUser: Profile;
  comments: Comment[];
  profilesById: Record<string, Profile>;
  isSaved: boolean;
  onToggleSave: (postId: string) => void;
  onSelectUser: (profile: Profile) => void;
  onSelectChannel?: (channelId: string) => void;
  onRequestReferral: (author: Profile, role: string, company: string) => void;
  onUpdateAttachments: (postId: string, attachments: PostAttachment[]) => Promise<void>;
  onEditPost: (
    postId: string,
    updates: { content: string; interest: string; visibility: PostVisibility }
  ) => Promise<void>;
  onTogglePin: (postId: string, pinned: boolean) => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
  onReportPost: (post: Post) => void;
  onAddComment: (postId: string, content: string, gif: GifItem | null) => Promise<void>;
  onEditComment: (commentId: string, content: string) => Promise<void>;
  onDeleteComment: (commentId: string) => Promise<void>;
}

export function PostCard({
  post,
  author,
  channel,
  currentUser,
  comments,
  profilesById,
  isSaved,
  onToggleSave,
  onSelectUser,
  onSelectChannel,
  onRequestReferral,
  onUpdateAttachments,
  onEditPost,
  onTogglePin,
  onDeletePost,
  onReportPost,
  onAddComment,
  onEditComment,
  onDeleteComment,
}: PostCardProps) {
  const isOwner = post.author_id === currentUser.id;
  const interestMeta = getInterestMeta(post.interest);

  // Edit post state
  const [editingPost, setEditingPost] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [editInterest, setEditInterest] = useState(post.interest);
  const [editVisibility, setEditVisibility] = useState<PostVisibility>(post.visibility);

  // Expanded folders
  const [openFolders, setOpenFolders] = useState<Record<number, boolean>>({});

  // Comments state
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentGif, setCommentGif] = useState<GifItem | null>(null);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');

  async function savePostEdits() {
    await onEditPost(post.id, {
      content: editContent.trim(),
      interest: editInterest,
      visibility: editVisibility,
    });
    setEditingPost(false);
  }

  async function handleCommentSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!commentText.trim() && !commentGif) return;
    await onAddComment(post.id, commentText.trim(), commentGif);
    setCommentText('');
    setCommentGif(null);
    setShowGifPicker(false);
    setShowComments(true);
  }

  function handleJoinSquad(idx: number) {
    const next = post.attachments.map((att, i) => {
      if (i !== idx || att.type !== 'gaming_lfg') return att;
      const joined = att.members.includes(currentUser.id);
      if (!joined && att.members.length >= att.maxSlots) return att;
      return {
        ...att,
        members: joined
          ? att.members.filter((id) => id !== currentUser.id)
          : [...att.members, currentUser.id],
      };
    });
    void onUpdateAttachments(post.id, next);
  }

  function handleRsvp(idx: number) {
    const next = post.attachments.map((att, i) => {
      if (i !== idx || att.type !== 'meetup_rsvp') return att;
      const going = att.attendees.includes(currentUser.id);
      return {
        ...att,
        attendees: going
          ? att.attendees.filter((id) => id !== currentUser.id)
          : [...att.attendees, currentUser.id],
      };
    });
    void onUpdateAttachments(post.id, next);
  }

  function handleVotePoll(idx: number, optionId: string) {
    const next = post.attachments.map((att, i) => {
      if (i !== idx || att.type !== 'poll') return att;
      return {
        ...att,
        options: att.options.map((opt) => {
          const withoutMe = opt.votes.filter((id) => id !== currentUser.id);
          return opt.id === optionId
            ? { ...opt, votes: [...withoutMe, currentUser.id] }
            : { ...opt, votes: withoutMe };
        }),
      };
    });
    void onUpdateAttachments(post.id, next);
  }

  return (
    <article className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 space-y-3 shadow-xs transition">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <Avatar
            profile={author}
            size="sm"
            showPresence
            onClick={() => author && onSelectUser(author)}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => author && onSelectUser(author)}
                className="text-sm font-bold hover:text-[var(--hc-accent)] transition truncate cursor-pointer"
              >
                @{author?.username || 'member'}
              </button>
              {post.pinned && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--hc-accent-soft)] text-[var(--hc-accent)]">
                  <Pin className="w-2.5 h-2.5" /> Pinned
                </span>
              )}
              {post.visibility === 'private' && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-500">
                  <Lock className="w-2.5 h-2.5" /> Friends
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--hc-muted)]">
              <span>{timeAgo(post.created_at)}</span>
              {post.edited && <span>• Edited</span>}
              <span>•</span>
              <span className="px-1.5 py-0.5 rounded-md bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
                {interestMeta.emoji} {interestMeta.label}
              </span>
              {channel && (
                <button
                  type="button"
                  onClick={() => onSelectChannel?.(channel.id)}
                  className="text-[var(--hc-accent)] font-semibold hover:underline cursor-pointer"
                >
                  #{channel.slug}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Post Controls */}
        <div className="flex items-center gap-1 shrink-0">
          {isOwner && (
            <>
              <button
                type="button"
                onClick={() => onTogglePin(post.id, !post.pinned)}
                title={post.pinned ? 'Unpin post' : 'Pin post'}
                className={`p-1.5 rounded-lg hover:bg-[var(--hc-surface-2)] transition cursor-pointer ${
                  post.pinned ? 'text-[var(--hc-accent)]' : 'text-[var(--hc-muted)]'
                }`}
              >
                <Pin className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditContent(post.content);
                  setEditInterest(post.interest);
                  setEditVisibility(post.visibility);
                  setEditingPost((v) => !v);
                }}
                title="Edit post"
                className="p-1.5 rounded-lg text-[var(--hc-muted)] hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)] transition cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDeletePost(post.id)}
                title="Delete post"
                className="p-1.5 rounded-lg text-[var(--hc-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          {!isOwner && (
            <button
              type="button"
              onClick={() => onReportPost(post)}
              title="Report post"
              className="p-1.5 rounded-lg text-[var(--hc-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Body or Edit Form */}
      {editingPost ? (
        <div className="space-y-2.5 p-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
          <textarea
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            rows={3}
            className="w-full rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] px-3 py-2 text-sm outline-none focus:border-[var(--hc-accent)]"
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={editInterest}
              onChange={(e) => setEditInterest(e.target.value)}
              className="rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1 text-xs"
            >
              {INTERESTS.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.emoji} {i.label}
                </option>
              ))}
            </select>
            <select
              value={editVisibility}
              onChange={(e) => setEditVisibility(e.target.value as PostVisibility)}
              className="rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1 text-xs"
            >
              <option value="public">Public Feed</option>
              <option value="private">Private (Friends Only)</option>
            </select>
            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setEditingPost(false)}
                className="px-2.5 py-1 rounded-lg text-xs border border-[var(--hc-border)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={savePostEdits}
                className="px-3 py-1 rounded-lg text-xs font-semibold bg-[var(--hc-accent)] text-white cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      ) : (
        post.content && (
          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
            {post.content}
          </p>
        )
      )}

      {/* Rich Media & Structured Cards */}
      {Array.isArray(post.attachments) && post.attachments.length > 0 && (
        <div className="space-y-2.5">
          {post.attachments.map((att, idx) => {
            if (att.type === 'image') {
              return (
                <div
                  key={idx}
                  className="rounded-xl overflow-hidden border border-[var(--hc-border)] bg-[var(--hc-surface-2)]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={att.url}
                    alt={att.name}
                    className="w-full max-h-96 object-cover"
                  />
                </div>
              );
            }

            if (att.type === 'video') {
              return (
                <video
                  key={idx}
                  controls
                  src={att.url}
                  className="w-full max-h-96 rounded-xl border border-[var(--hc-border)] bg-black"
                />
              );
            }

            if (att.type === 'audio') {
              return (
                <div
                  key={idx}
                  className="flex items-center gap-3 p-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)]"
                >
                  <span className="text-lg">🎙️</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold mb-1">{att.name}</p>
                    <audio controls src={att.url} className="w-full h-8" />
                  </div>
                </div>
              );
            }

            if (att.type === 'gif') {
              return (
                <div
                  key={idx}
                  className={`rounded-2xl p-4 bg-gradient-to-br ${att.gif.bg} text-white inline-flex items-center gap-3 min-w-[220px] shadow-sm`}
                >
                  <span className="text-3xl">{att.gif.emoji}</span>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider font-bold px-1.5 py-0.5 rounded bg-black/25">
                      GIF
                    </span>
                    <p className="text-sm font-bold mt-0.5">{att.gif.title}</p>
                    {att.gif.subtitle && (
                      <p className="text-xs text-white/85">{att.gif.subtitle}</p>
                    )}
                  </div>
                </div>
              );
            }

            if (att.type === 'file') {
              return (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-[var(--hc-accent)] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{att.name}</p>
                      <p className="text-[11px] text-[var(--hc-muted)]">{att.sizeLabel}</p>
                    </div>
                  </div>
                  {att.url && (
                    <a
                      href={att.url}
                      download={att.name}
                      className="text-xs font-semibold text-[var(--hc-accent)] hover:underline shrink-0"
                    >
                      Download
                    </a>
                  )}
                </div>
              );
            }

            if (att.type === 'folder') {
              const isOpen = Boolean(openFolders[idx]);
              return (
                <div
                  key={idx}
                  className="rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOpenFolders((prev) => ({ ...prev, [idx]: !prev[idx] }))
                    }
                    className="w-full flex items-center justify-between p-3 text-left hover:bg-[var(--hc-surface)]/50 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <FolderOpen className="w-4 h-4 text-[var(--hc-accent)]" />
                      <span className="text-xs font-semibold">{att.name}</span>
                      <span className="text-[11px] text-[var(--hc-muted)]">
                        ({att.files.length} files)
                      </span>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[var(--hc-muted)]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[var(--hc-muted)]" />
                    )}
                  </button>
                  {isOpen && (
                    <ul className="border-t border-[var(--hc-border)] divide-y divide-[var(--hc-border)] px-3 py-1">
                      {att.files.map((f, fi) => (
                        <li
                          key={fi}
                          className="py-1.5 flex items-center justify-between text-xs"
                        >
                          <span className="truncate">{f.name}</span>
                          <span className="text-[11px] text-[var(--hc-muted)] shrink-0 ml-2">
                            {f.sizeLabel}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            }

            if (att.type === 'job_referral') {
              return (
                <div
                  key={idx}
                  className="rounded-xl p-3.5 bg-[var(--hc-accent-soft)] border border-[var(--hc-accent-border)] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="p-2 rounded-xl bg-[var(--hc-surface)] text-[var(--hc-accent)]">
                      <Briefcase className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--hc-accent)]">
                        Job Referral
                      </span>
                      <h4 className="text-sm font-bold">{att.role}</h4>
                      <p className="text-xs text-[var(--hc-muted)]">
                        {att.company} • {att.mode}
                        {att.experience ? ` • ${att.experience}` : ''}
                      </p>
                    </div>
                  </div>
                  {author && !isOwner && (
                    <button
                      type="button"
                      onClick={() =>
                        onRequestReferral(author, att.role, att.company)
                      }
                      className="px-3 py-1.5 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold hover:opacity-90 transition cursor-pointer"
                    >
                      Request Referral
                    </button>
                  )}
                </div>
              );
            }

            if (att.type === 'gaming_lfg') {
              const joined = att.members.includes(currentUser.id);
              const full = att.members.length >= att.maxSlots;
              return (
                <div
                  key={idx}
                  className="rounded-xl p-3.5 bg-[var(--hc-surface-2)] border border-[var(--hc-border)] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-500">
                      <Gamepad2 className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-500">
                        Gaming LFG Squad
                      </span>
                      <h4 className="text-sm font-bold">{att.game}</h4>
                      <p className="text-xs text-[var(--hc-muted)]">
                        {att.rankMode} •{' '}
                        <strong className="text-[var(--hc-text)]">
                          {att.members.length}/{att.maxSlots} slots filled
                        </strong>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!joined && full}
                    onClick={() => handleJoinSquad(idx)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      joined
                        ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                        : 'bg-[var(--hc-accent)] text-white hover:opacity-90 disabled:opacity-40'
                    }`}
                  >
                    {joined ? '✓ In Squad' : full ? 'Squad Full' : 'Join Squad'}
                  </button>
                </div>
              );
            }

            if (att.type === 'food_rating') {
              return (
                <div
                  key={idx}
                  className="rounded-xl p-3.5 bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="p-2 rounded-xl bg-amber-500/20 text-amber-500">
                      <Utensils className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-500">
                        Food Spot Rating • {att.priceRange}
                      </span>
                      <h4 className="text-sm font-bold">{att.spot}</h4>
                      <p className="text-xs text-[var(--hc-muted)]">
                        Dish: <strong className="text-[var(--hc-text)]">{att.dish}</strong>
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold text-amber-500">
                      {'★'.repeat(att.rating)}
                      {'☆'.repeat(Math.max(0, 5 - att.rating))}
                    </div>
                    <span className="text-[11px] text-[var(--hc-muted)]">
                      {att.rating}.0 / 5
                    </span>
                  </div>
                </div>
              );
            }

            if (att.type === 'meetup_rsvp') {
              const going = att.attendees.includes(currentUser.id);
              return (
                <div
                  key={idx}
                  className="rounded-xl p-3.5 bg-[var(--hc-surface-2)] border border-[var(--hc-border)] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="p-2 rounded-xl bg-[var(--hc-accent-soft)] text-[var(--hc-accent)]">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--hc-accent)]">
                        Hyderabad Meetup
                      </span>
                      <h4 className="text-sm font-bold">{att.title}</h4>
                      <p className="text-xs text-[var(--hc-muted)]">
                        {att.when} • {att.venue}
                      </p>
                      <p className="text-[11px] text-[var(--hc-muted)] mt-0.5 inline-flex items-center gap-1">
                        <Users className="w-3 h-3" /> {att.attendees.length} going
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRsvp(idx)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      going
                        ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                        : 'bg-[var(--hc-accent)] text-white hover:opacity-90'
                    }`}
                  >
                    {going ? '✓ Going' : 'RSVP Going'}
                  </button>
                </div>
              );
            }

            if (att.type === 'poll') {
              const totalVotes = att.options.reduce(
                (sum, o) => sum + o.votes.length,
                0
              );
              return (
                <div
                  key={idx}
                  className="rounded-xl p-3.5 bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-2"
                >
                  <p className="text-xs font-bold">📊 {att.question}</p>
                  <div className="space-y-1.5">
                    {att.options.map((opt) => {
                      const pct = totalVotes
                        ? Math.round((opt.votes.length / totalVotes) * 100)
                        : 0;
                      const voted = opt.votes.includes(currentUser.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleVotePoll(idx, opt.id)}
                          className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition cursor-pointer ${
                            voted
                              ? 'border-[var(--hc-accent)] bg-[var(--hc-accent-soft)]'
                              : 'border-[var(--hc-border)] bg-[var(--hc-surface)] hover:border-[var(--hc-accent)]'
                          }`}
                        >
                          <div
                            className="absolute inset-y-0 left-0 bg-[var(--hc-accent-soft)] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                          <div className="relative flex items-center justify-between font-medium">
                            <span>
                              {voted ? '✓ ' : ''}
                              {opt.text}
                            </span>
                            <span className="text-[11px] text-[var(--hc-muted)]">
                              {pct}% ({opt.votes.length})
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[var(--hc-muted)]">
                    {totalVotes} vote{totalVotes === 1 ? '' : 's'}
                  </p>
                </div>
              );
            }

            return null;
          })}
        </div>
      )}

      {/* Footer Actions */}
      <div className="flex items-center justify-between pt-2 border-t border-[var(--hc-border)]">
        <button
          type="button"
          onClick={() => setShowComments((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--hc-muted)] hover:text-[var(--hc-accent)] transition cursor-pointer"
        >
          <MessageSquare className="w-4 h-4" />
          {comments.length} {comments.length === 1 ? 'Comment' : 'Comments'}
        </button>

        <button
          type="button"
          onClick={() => onToggleSave(post.id)}
          className={`inline-flex items-center gap-1.5 text-xs font-medium transition cursor-pointer ${
            isSaved
              ? 'text-[var(--hc-accent)]'
              : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
          }`}
        >
          <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
          {isSaved ? 'Saved' : 'Save'}
        </button>
      </div>

      {/* Comments Section (Text + GIF replies, Inline Edit & Delete) */}
      {showComments && (
        <div className="pt-2 border-t border-[var(--hc-border)] space-y-3">
          {comments.length === 0 ? (
            <p className="text-xs text-[var(--hc-muted)]">
              No comments yet. Drop a reply or a GIF!
            </p>
          ) : (
            <div className="space-y-2.5">
              {comments.map((c) => {
                const cAuthor = profilesById[c.author_id];
                const isMine = c.author_id === currentUser.id;
                const isEditing = editingCommentId === c.id;

                return (
                  <div
                    key={c.id}
                    className="flex items-start gap-2 bg-[var(--hc-surface-2)] rounded-xl p-2.5 border border-[var(--hc-border)]"
                  >
                    <Avatar
                      profile={cAuthor}
                      size="xs"
                      onClick={() => cAuthor && onSelectUser(cAuthor)}
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs">
                          <button
                            type="button"
                            onClick={() => cAuthor && onSelectUser(cAuthor)}
                            className="font-bold hover:text-[var(--hc-accent)] cursor-pointer"
                          >
                            @{cAuthor?.username || 'member'}
                          </button>
                          <span className="text-[10px] text-[var(--hc-muted)]">
                            {timeAgo(c.created_at)}
                            {c.edited ? ' • Edited' : ''}
                          </span>
                        </div>
                        {isMine && !isEditing && (
                          <div className="flex items-center gap-1">
                            {c.content && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCommentId(c.id);
                                  setEditingCommentText(c.content);
                                }}
                                title="Edit comment"
                                className="p-1 rounded text-[var(--hc-muted)] hover:text-[var(--hc-text)] cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteComment(c.id)}
                              title="Delete comment"
                              className="p-1 rounded text-[var(--hc-muted)] hover:text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>

                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            value={editingCommentText}
                            onChange={(e) => setEditingCommentText(e.target.value)}
                            className="flex-1 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1 text-xs outline-none focus:border-[var(--hc-accent)]"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              await onEditComment(c.id, editingCommentText.trim());
                              setEditingCommentId(null);
                            }}
                            className="p-1.5 rounded-lg bg-[var(--hc-accent)] text-white cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCommentId(null)}
                            className="p-1.5 rounded-lg border border-[var(--hc-border)] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <>
                          {c.content && (
                            <p className="text-xs leading-relaxed break-words">
                              {c.content}
                            </p>
                          )}
                          {c.gif && (
                            <div
                              className={`mt-1 rounded-xl px-3 py-2 bg-gradient-to-br ${c.gif.bg} text-white inline-flex items-center gap-2`}
                            >
                              <span className="text-lg">{c.gif.emoji}</span>
                              <div>
                                <p className="text-[11px] font-bold leading-tight">
                                  {c.gif.title}
                                </p>
                                {c.gif.subtitle && (
                                  <p className="text-[10px] text-white/80">
                                    {c.gif.subtitle}
                                  </p>
                                )}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Add Comment Form */}
          <form onSubmit={handleCommentSubmit} className="space-y-2">
            {commentGif && (
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-[var(--hc-accent-soft)] text-xs text-[var(--hc-accent)]">
                <span>
                  {commentGif.emoji} GIF: {commentGif.title}
                </span>
                <button
                  type="button"
                  onClick={() => setCommentGif(null)}
                  className="cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment..."
                className="flex-1 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
              />
              <button
                type="button"
                onClick={() => setShowGifPicker((v) => !v)}
                className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                  showGifPicker
                    ? 'border-[var(--hc-accent)] bg-[var(--hc-accent-soft)] text-[var(--hc-accent)]'
                    : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-[var(--hc-muted)]'
                }`}
              >
                GIF
              </button>
              <button
                type="submit"
                disabled={!commentText.trim() && !commentGif}
                className="p-2 rounded-xl bg-[var(--hc-accent)] text-white disabled:opacity-45 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>

            {showGifPicker && (
              <div className="grid grid-cols-3 gap-1.5 p-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
                {CURATED_GIFS.map((gif) => (
                  <button
                    key={gif.id}
                    type="button"
                    onClick={() => {
                      setCommentGif(gif);
                      setShowGifPicker(false);
                    }}
                    className={`rounded-lg p-2 bg-gradient-to-br ${gif.bg} text-white text-left cursor-pointer`}
                  >
                    <div className="text-base">{gif.emoji}</div>
                    <div className="text-[10px] font-bold truncate">{gif.title}</div>
                  </button>
                ))}
              </div>
            )}
          </form>
        </div>
      )}
    </article>
  );
}
