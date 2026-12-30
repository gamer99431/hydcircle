'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { isSingleEmoji, removeThread, setReaction } from './comments';
import { supabase } from './supabase';
import type { Comment, Post } from './types';

type Draft = Pick<Comment, 'post_id' | 'parent_comment_id' | 'content' | 'gif_url'>;

async function loadComments(postIds: string[]) {
  const rows: Comment[] = [];
  // Bound the URL size and page past PostgREST's row cap on busy feeds.
  for (let i = 0; i < postIds.length; i += 80) {
    const ids = postIds.slice(i, i + 80);
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await supabase
        .from('comments')
        .select('*, comment_reactions(user_id, emoji)')
        .in('post_id', ids)
        .order('created_at')
        .order('id')
        .order('created_at', { referencedTable: 'comment_reactions' })
        .range(offset, offset + 499);
      if (error) throw error;
      rows.push(...(data as Comment[]));
      if (data.length < 500) break;
    }
  }
  return rows;
}

export function useFeedComments(
  posts: Post[],
  userId: string,
  preview: boolean,
  suspended: boolean,
  notify: (message: string, tone: 'error' | 'success') => void,
  initialComments: Comment[] = []
) {
  const [comments, setComments] = useState<Comment[]>(() => initialComments);
  const pending = useRef(new Set<string>());
  const generation = useRef(0);
  const [revision, refresh] = useState(0);
  const invalidate = useCallback(() => {
    generation.current++;
    refresh((n) => n + 1);
  }, []);

  useEffect(() => {
    if (preview || suspended) return;
    const channel = supabase
      .channel(`comments:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comments' }, invalidate)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'comment_reactions' },
        invalidate
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') invalidate();
      });
    window.addEventListener('online', invalidate);
    document.addEventListener('visibilitychange', invalidate);
    return () => {
      window.removeEventListener('online', invalidate);
      document.removeEventListener('visibilitychange', invalidate);
      void supabase.removeChannel(channel);
    };
  }, [invalidate, preview, suspended, userId]);

  useEffect(() => {
    if (preview || suspended || pending.current.size || document.hidden) return;
    const request = ++generation.current;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const rows = await loadComments(posts.map((p) => p.id));
        if (!cancelled && request === generation.current) setComments(rows);
      } catch {
        if (!cancelled && request === generation.current)
          notify('Could not refresh comments.', 'error');
      }
    }, 80);
    return () => {
      window.clearTimeout(timer);
      cancelled = true;
    };
  }, [posts, revision, notify, preview, suspended]);

  async function save(draft: Draft, id?: string) {
    const now = new Date().toISOString();
    let row: Comment;
    if (preview) {
      row = {
        ...draft,
        id: id ?? crypto.randomUUID(),
        author_id: userId,
        created_at: now,
        updated_at: now,
      };
    } else {
      const query = id
        ? supabase.from('comments').update({ content: draft.content }).eq('id', id)
        : supabase.from('comments').insert({ ...draft, author_id: userId });
      const { data, error } = await query.select().single();
      if (error) throw error;
      row = data as Comment;
      invalidate();
    }
    setComments((prev) =>
      prev.some((c) => c.id === row.id)
        ? prev.map((c) =>
            c.id === row.id ? { ...c, content: row.content, updated_at: row.updated_at } : c
          )
        : [...prev, row]
    );
  }

  async function remove(id: string) {
    if (!preview) {
      const { error } = await supabase.from('comments').delete().eq('id', id).select('id').single();
      if (error) throw error;
      invalidate();
    }
    setComments((prev) => removeThread(prev, id));
  }

  async function react(comment: Comment, emoji: string) {
    const key = `${comment.id}:${emoji}`;
    if (!isSingleEmoji(emoji) || pending.current.has(key)) return;
    const reaction = { user_id: userId, emoji };
    const wasActive = !!comment.comment_reactions?.some(
      (r) => r.user_id === userId && r.emoji === emoji
    );
    const apply = (enabled: boolean) =>
      setComments((prev) =>
        prev.map((c) =>
          c.id !== comment.id
            ? c
            : {
                ...c,
                comment_reactions: setReaction(c.comment_reactions ?? [], reaction, enabled),
              }
        )
      );
    apply(!wasActive);
    if (preview) return;
    // Defer snapshots until all concurrent toggles settle. Roll back only
    // this user's specific emoji, never the entire comment's reactions.
    generation.current++;
    pending.current.add(key);
    try {
      const payload = { ...reaction, comment_id: comment.id };
      const table = supabase.from('comment_reactions');
      const { error } = await (wasActive ? table.delete().match(payload) : table.insert(payload));
      if (error) throw error;
    } catch {
      apply(wasActive);
      notify('Could not update reaction. Try again.', 'error');
    } finally {
      pending.current.delete(key);
      if (!pending.current.size) invalidate();
    }
  }

  async function report(id: string, reason: string) {
    if (!preview) {
      const { error } = await supabase.from('reports').insert({
        reporter_id: userId,
        target_type: 'comment',
        target_id: id,
        reason,
      });
      if (error) throw error;
    }
    notify('Comment reported to moderators.', 'success');
  }

  return { comments, actions: { save, remove, react, report } };
}

export type CommentActions = ReturnType<typeof useFeedComments>['actions'];
