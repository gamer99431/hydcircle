'use client';

import { Motion } from '@/components/Motion';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowUp, ChevronDown, MoreHorizontal, Reply, SmilePlus, X } from 'lucide-react';
import { aggregateReactions, groupThreads, replyTarget } from '@/lib/comments';
import { formatRelativeTime } from '@/lib/feed-utils';
import type { Comment, PublicProfile } from '@/lib/types';
import type { CommentActions } from '@/lib/use-feed-comments';
import CommentMenu from './CommentMenu';
import CommentReactions, { EmojiPicker } from './CommentReactions';
import GifPickerSheet from './GifPickerSheet';
import UserAvatar from './UserAvatar';

interface ThreadProps {
  actions: CommentActions;
  currentUserId: string;
  currentUsername: string;
  profilesById: Record<string, PublicProfile>;
  viewerIsStaff: boolean;
  nowMs: number;
  onSelectMention: (username: string) => void;
  renderContent: (text: string) => ReactNode;
  onReply: (comment: Comment, username: string) => void;
}

function CommentRow({ comment, context }: { comment: Comment; context: ThreadProps }) {
  const {
    currentUserId,
    currentUsername,
    profilesById,
    viewerIsStaff,
    actions,
    nowMs,
    onSelectMention,
    renderContent,
    onReply,
  } = context;
  const profile = profilesById[comment.author_id];
  const own = comment.author_id === currentUserId;
  const username = profile?.username || (own ? currentUsername : 'member');
  const [menu, setMenu] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [more, setMore] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
  const reactions = aggregateReactions(comment.comment_reactions ?? [], currentUserId);

  function pickReaction(symbol: string) {
    setMore(false);
    setAnchor(null);
    void actions.react(comment, symbol);
  }

  function cancelHold() {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  }
  useEffect(() => cancelHold, []);

  function startHold(e: React.PointerEvent) {
    cancelHold();
    const target = e.target as Element;
    if (
      !e.isPrimary ||
      e.pointerType === 'mouse' ||
      (target.closest('button') && !target.closest('p'))
    )
      return;
    const timer = window.setTimeout(() => {
      hold.current = null;
      setAnchor(row.current);
      navigator.vibrate?.(12);
    }, 420);
    hold.current = { timer, x: e.clientX, y: e.clientY };
  }

  return (
    <>
      <div
        ref={row}
        data-comment={comment.id}
        className="min-w-0 touch-manipulation select-none [-webkit-touch-callout:none]"
        onPointerDown={startHold}
        onPointerMove={(e) => {
          const start = hold.current;
          if (start && Math.hypot(start.x - e.clientX, start.y - e.clientY) > 10) cancelHold();
        }}
        onPointerCancel={cancelHold}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="flex h-8 min-w-0 items-center gap-2">
          <UserAvatar
            username={username}
            avatarUrl={profile?.avatar_url}
            avatarIcon={profile?.avatar_icon}
            size="sm"
            className="aspect-square border-0"
          />
          <button
            type="button"
            onClick={() => onSelectMention(username)}
            className="min-w-0 truncate text-[13px] font-bold hover:underline"
          >
            @{username}
          </button>
          <time
            dateTime={comment.created_at}
            className="shrink-0 text-xs text-[var(--thread-muted)]"
          >
            {formatRelativeTime(comment.created_at, nowMs)
              .replace(/ ago$/, '')
              .replace(/^0m$/, 'just now')}
          </time>
          <button
            type="button"
            aria-label={`Options for @${username} comment`}
            onClick={() => setMenu(true)}
            className="ml-auto grid size-8 shrink-0 place-items-center rounded-full text-[var(--thread-muted)] hover:bg-[var(--thread-pill)]"
          >
            <MoreHorizontal size={18} />
          </button>
        </div>
        <div className="ml-10 min-w-0">
          {comment.content && (
            <p className="whitespace-pre-wrap text-sm leading-[1.45] [overflow-wrap:anywhere]">
              {renderContent(comment.content)}
            </p>
          )}
          {comment.gif_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={comment.gif_url}
              alt="Comment GIF"
              draggable={false}
              loading="lazy"
              className="mt-1.5 h-auto max-h-52 w-auto max-w-full rounded-xl object-cover"
            />
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-semibold text-[var(--thread-muted)]">
            {reactions.map(({ emoji, count, mine }) => (
              <button
                key={emoji}
                type="button"
                aria-pressed={mine}
                onClick={() => void actions.react(comment, emoji)}
                className="inline-flex min-h-7 items-center gap-1.5 rounded-full bg-[var(--thread-pill)] px-2.5 leading-none text-[var(--text)] aria-pressed:bg-[var(--reaction-bg)] aria-pressed:text-[var(--reaction-text)]"
              >
                <span className="reaction-emoji text-sm leading-none">{emoji}</span>
                {count}
              </button>
            ))}
            <button
              type="button"
              className="inline-flex min-h-8 items-center gap-1 px-1 hover:text-[var(--text)]"
              onClick={() => onReply(comment, username)}
            >
              <Reply size={14} />
              Reply
            </button>
            <button
              type="button"
              aria-label={`React to @${username} comment`}
              onClick={() => setAnchor(row.current)}
              className="grid size-8 place-items-center rounded-full hover:bg-[var(--thread-pill)] hover:text-[var(--text)]"
            >
              <SmilePlus size={16} />
            </button>
          </div>
        </div>
      </div>
      <Motion kind="modal">{anchor && (
        <CommentReactions
          anchor={anchor}
          onClose={() => setAnchor(null)}
          onMore={() => {
            setAnchor(null);
            setMore(true);
          }}
          onPick={pickReaction}
        />
      )}</Motion>
      <Motion kind="sheet">
        {more && <EmojiPicker onPick={pickReaction} onClose={() => setMore(false)} />}
      </Motion>
      <Motion kind="sheet">{menu && (
        <CommentMenu
          comment={comment}
          own={own}
          staff={viewerIsStaff}
          actions={actions}
          onClose={() => setMenu(false)}
        />
      )}</Motion>
    </>
  );
}

function Thread({
  root,
  replies,
  context,
}: {
  root: Comment;
  replies: Comment[];
  context: ThreadProps;
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? replies : replies.slice(-2);
  // The 2rem avatar and each branch share a 1rem center axis.
  const spine =
    'pointer-events-none absolute left-4 w-[1.5px] -translate-x-1/2 bg-[var(--thread-spine)]';
  return (
    <div className="py-3.5 first:pt-0">
      <div className="relative">
        {replies.length > 0 && <span aria-hidden className={`${spine} top-9 bottom-0`} />}
        <CommentRow comment={root} context={context} />
        {replies.length > 2 && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
            className="ml-10 inline-flex min-h-8 items-center gap-1.5 text-xs font-semibold text-[var(--thread-muted)]"
          >
            <ChevronDown size={14} className={expanded ? 'rotate-180' : ''} />
            {expanded ? 'Hide replies' : `View ${replies.length} replies`}
          </button>
        )}
      </div>
      {visible.map((reply, i) => (
        <div key={reply.id} className="relative pt-3 pl-10">
          <span
            aria-hidden
            className={`${spine} top-0 ${i === visible.length - 1 ? 'h-4' : 'bottom-0'}`}
          />
          <svg
            aria-hidden
            className="absolute top-4 left-4 h-4 w-5 overflow-visible text-[var(--thread-spine)]"
            viewBox="0 0 20 16"
            fill="none"
          >
            <path
              d="M0 0 Q0 12 12 12 H18"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <CommentRow comment={reply} context={context} />
        </div>
      ))}
    </div>
  );
}

interface Props extends Omit<ThreadProps, 'onReply'> {
  open: boolean;
  postId: string;
  comments: Comment[];
  onNotify: (message: string, tone: 'error') => void;
}

export default function PostComments({ open, postId, comments, onNotify, ...props }: Props) {
  const [draft, setDraft] = useState('');
  const [gif, setGif] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [target, setTarget] = useState<ReturnType<typeof replyTarget> | null>(null);
  const [sending, setSending] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const threads = useMemo(() => (open ? groupThreads(comments) : []), [comments, open]);
  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }, [draft, open]);

  if (!open) return null;

  function onReply(comment: Comment, username: string) {
    if (sending) return;
    const next = replyTarget(comment, username);
    setTarget(next);
    input.current?.focus({ preventScroll: true });
    input.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  const canSend = !sending && (!!draft.trim() || !!gif);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!canSend) return;
    const prefix = target?.prefix ?? '';
    const text = draft.trim();
    setSending(true);
    try {
      await props.actions.save({
        post_id: postId,
        parent_comment_id: target?.parentId ?? null,
        content: (text === prefix.trim() || text.startsWith(prefix) ? text : prefix + text).trim(),
        gif_url: gif,
      });
      setDraft('');
      setTarget(null);
      setGif(null);
    } catch {
      onNotify('Could not send comment. Check that the thread is still available.', 'error');
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      aria-label="Comments"
      className="min-w-0 bg-[var(--thread-bg)] [&_button]:cursor-pointer"
    >
      <div className="divide-y divide-[var(--thread-divider)]">
        {threads.map((thread) => (
          <Thread key={thread.root.id} {...thread} context={{ ...props, onReply }} />
        ))}
      </div>
      {gif && (
        <div className="relative mb-2 w-fit max-w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={gif}
            alt="Selected GIF"
            className="h-auto max-h-28 w-auto max-w-full rounded-xl object-cover"
          />
          <button
            type="button"
            disabled={sending}
            aria-label="Remove GIF"
            onClick={() => setGif(null)}
            className="absolute top-1 right-1 grid size-7 place-items-center rounded-full bg-black/75 text-white"
          >
            <X size={16} />
          </button>
        </div>
      )}
      {target && (
        <button
          type="button"
          aria-label="Cancel reply"
          disabled={sending}
          onClick={() => setTarget(null)}
          className="mb-2 flex min-h-8 max-w-full items-center gap-2 rounded-full bg-[var(--thread-pill)] pr-2 pl-3 text-xs text-[var(--thread-muted)]"
        >
          <span className="truncate">
            Replying to <strong className="text-[var(--text)]">@{target.username}</strong>
          </span>
          <X className="shrink-0" size={15} />
        </button>
      )}
      <form
        onSubmit={send}
        aria-label="Comment composer"
        className="flex w-full min-w-0 items-center gap-2 overflow-hidden rounded-full border border-[var(--thread-edge)] bg-[var(--thread-pill)] p-1.5 focus-within:border-[var(--thread-muted)]"
      >
        <button
          type="button"
          disabled={sending}
          aria-label="Add GIF to comment"
          onClick={() => setPicker(true)}
          className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-[var(--thread-edge)]"
        >
          <span className="rounded-[5px] border-[1.5px] border-current px-1 py-0.5 text-[10px] leading-3 font-extrabold">
            GIF
          </span>
        </button>
        <textarea
          ref={input}
          rows={1}
          aria-label="Comment text"
          readOnly={sending}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={target ? 'Write a reply…' : 'Add a comment…'}
          className="max-h-[4.5rem] min-w-0 flex-1 resize-none bg-transparent text-sm leading-6 outline-none placeholder:text-[var(--thread-muted)]"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send comment"
          className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--text)] text-[var(--thread-bg)] disabled:opacity-45"
        >
          <ArrowUp size={20} strokeWidth={2.25} />
        </button>
      </form>
      <Motion kind="sheet">{picker && (
        <GifPickerSheet
          open
          onClose={() => setPicker(false)}
          onSelectGif={setGif}
          actionLabel="Use"
        />
      )}</Motion>
    </section>
  );
}
