import { describe, expect, test } from 'bun:test';
import { mergePosts } from './feed-utils';

function post(id, time, overrides = {}) {
  const created_at = `2026-12-29T${time}Z`;
  return { id, created_at, updated_at: created_at, visibility: 'public', ...overrides };
}

describe('newest-first post feeds', () => {
  test('interleaves public, following and own posts without promoting pins or edits', () => {
    const pinned = post('a', '10:00:00', { is_pinned: true, updated_at: '2026-12-29T14:00:00Z' });
    const following = post('b', '11:00:00', { visibility: 'private' });
    const fresh = post('c', '12:00:00');
    const publicPosts = Object.freeze([pinned, fresh]);
    expect(mergePosts(publicPosts, [following], [fresh, following, pinned]))
      .toEqual([fresh, following, pinned]);
  });

  test('preserves PostgreSQL microseconds and breaks equal timestamps by descending id', () => {
    const newest = post('a', '10:00:00.123456');
    const earlier = post('b', '10:00:00.12345');
    const tied = post('c', '10:00:00', { created_at: '2026-12-29T15:30:00.123450+05:30' });
    expect(mergePosts([earlier, tied, newest])).toEqual([newest, tied, earlier]);
    expect(mergePosts([newest, tied, earlier])).toEqual([newest, tied, earlier]);
  });

  test('a cross-post leads both feeds exactly once, regardless of insert and Realtime arrival order', () => {
    const old = [post('a', '09:00:00'), post('b', '09:00:00', { visibility: 'private' })];
    const city = post('c', '10:00:00');
    const followers = post('d', '10:00:00', { visibility: 'private' });
    for (const batches of [[[city, followers], [city]], [[followers], [city, followers]]]) {
      const merged = batches.reduce((feed, batch) => mergePosts(feed, batch), old);
      expect(merged.filter(p => p.visibility === 'public')).toEqual([city, old[0]]);
      expect(merged.filter(p => p.visibility === 'private')).toEqual([followers, old[1]]);
    }
  });

  test('late arrivals neither displace newer posts nor undo newer versions of the same post', () => {
    const original = post('a', '10:00:00');
    const edited = { ...original, updated_at: '2026-12-29T12:00:00Z', content: 'Edited' };
    const fresh = post('b', '11:00:00');
    expect(mergePosts([fresh, edited], [original])).toEqual([fresh, edited]);
    expect(mergePosts([original], [edited, fresh])).toEqual([fresh, edited]);
  });
});
