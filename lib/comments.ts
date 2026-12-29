import emojiRegex from 'emoji-regex';
import type { Comment, CommentReaction } from './types';

const emoji = new RegExp(`^(?:${emojiRegex().source})$`);

export function isSingleEmoji(value: string) {
  return (
    value.length <= 32 &&
    value === value.trim() &&
    [...value].length <= 16 &&
    emoji.test(value) &&
    !/^\p{Emoji_Modifier}$/u.test(value)
  );
}

export function groupThreads(comments: Comment[]) {
  const ordered = [...comments].sort(
    (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id)
  );
  const byId = new Map(ordered.map((c) => [c.id, c]));
  const replies = new Map<string, Comment[]>();
  const roots: Comment[] = [];
  for (const c of ordered) {
    // Roots can be absent when blocked. Never infer their author or content.
    let root = c;
    const seen = new Set([c.id]);
    while (root.parent_comment_id) {
      const parent = byId.get(root.parent_comment_id);
      if (!parent || parent.post_id !== c.post_id || seen.has(parent.id)) break;
      seen.add(parent.id);
      root = parent;
    }
    if (root === c) roots.push(c);
    else {
      if (!replies.has(root.id)) replies.set(root.id, []);
      replies.get(root.id)!.push(c);
    }
  }
  return roots.map((root) => ({ root, replies: replies.get(root.id) ?? [] }));
}

export function replyTarget(comment: Comment, username: string) {
  return {
    parentId: comment.parent_comment_id ?? comment.id,
    username,
    prefix: comment.parent_comment_id ? `@${username} ` : '',
  };
}

export function removeThread(rows: Comment[], id: string) {
  return rows.filter((c) => c.id !== id && c.parent_comment_id !== id);
}

export function aggregateReactions(rows: CommentReaction[], userId: string) {
  const users = new Map<string, Set<string>>();
  for (const { emoji, user_id } of rows) {
    if (!isSingleEmoji(emoji)) continue;
    if (!users.has(emoji)) users.set(emoji, new Set());
    users.get(emoji)!.add(user_id);
  }
  return Array.from(users, ([emoji, ids]) => ({
    emoji,
    count: ids.size,
    mine: ids.has(userId),
  }));
}

// Apply an explicit target rather than inverting the current snapshot: a
// realtime echo and a write response may arrive in either order.
export function setReaction(rows: CommentReaction[], reaction: CommentReaction, enabled: boolean) {
  if (!isSingleEmoji(reaction.emoji)) return rows;
  const matches = (r: CommentReaction) =>
    r.user_id === reaction.user_id && r.emoji === reaction.emoji;
  if (!enabled) return rows.filter((r) => !matches(r));
  return rows.some(matches) ? rows : [...rows, reaction];
}
