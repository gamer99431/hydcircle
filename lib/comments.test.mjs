import { describe, expect, test } from 'bun:test';
import {
  aggregateReactions,
  groupThreads,
  isSingleEmoji,
  removeThread,
  replyTarget,
  setReaction,
} from './comments';

const row = (id, minute, parent_comment_id = null) => ({
  id,
  post_id: 'p',
  parent_comment_id,
  created_at: `2026-12-29T10:0${minute}:00Z`,
});

describe('inline threads', () => {
  test('orders roots and their flattened replies independently', () => {
    const rows = [row('c', 5, 'b'), row('d', 3), row('a', 1), row('b', 2, 'a'), row('e', 4, 'a')];
    const threads = groupThreads(rows);
    expect(threads.map((t) => t.root.id)).toEqual(['a', 'd']);
    expect(threads[0].replies.map((r) => r.id)).toEqual(['b', 'e', 'c']);
    expect(threads[1].replies).toEqual([]);
    expect(replyTarget(rows[3], 'roy')).toEqual({
      parentId: 'a',
      prefix: '@roy ',
      username: 'roy',
    });
    expect(replyTarget(rows[2], 'ana').prefix).toBe('');
  });

  test('keeps visible orphans but cascades local removal of a root and its replies', () => {
    const rows = [row('a', 1), row('b', 2, 'a'), row('c', 3, 'a'), row('d', 4, 'hidden')];
    expect(groupThreads(rows).map((t) => t.root.id)).toEqual(['a', 'd']);
    expect(removeThread(rows, 'a')).toEqual([rows[3]]);
    expect(removeThread(rows, 'b')).toEqual([rows[0], rows[2], rows[3]]);
  });
});

describe('comment reactions', () => {
  test('optimistic add, repeated echoes, removal and rollback preserve others and custom reactions', () => {
    const heart = { user_id: 'me', emoji: '❤️' };
    const other = { ...heart, user_id: 'other' };
    const custom = { ...heart, emoji: '🧑🏽‍🚀' };
    const added = setReaction([other], heart, true);
    const both = setReaction(setReaction(added, heart, true), custom, true);
    expect(aggregateReactions([...both, other, { ...heart, emoji: 'bad' }], 'me')).toEqual([
      { emoji: '❤️', count: 2, mine: true },
      { emoji: custom.emoji, count: 1, mine: true },
    ]);
    const removed = setReaction(both, heart, false);
    expect(removed).toEqual([other, custom]);
    expect(setReaction(removed, custom, false)).toEqual([other]);
    expect(aggregateReactions(setReaction(removed, heart, true), 'me')).toEqual(
      aggregateReactions(both, 'me')
    );
    expect(added).toEqual([other, heart]);
  });

  test('accepts one complete Unicode emoji, including flags, tones, keycaps and ZWJ sequences', () => {
    for (const value of ['❤️', '👍🏿', '👩🏽‍💻', '👨‍👩‍👧‍👦', '🇮🇳', '1️⃣', '🫠', '☕']) {
      expect(isSingleEmoji(value)).toBe(true);
    }
    for (const value of [
      '',
      '1',
      'hi',
      '😮!',
      '❤️❤️',
      '😃🔥',
      '😄\n',
      '👍‍',
      '🏽',
      '👩‍'.repeat(9),
    ]) {
      expect(isSingleEmoji(value)).toBe(false);
    }
  });
});
