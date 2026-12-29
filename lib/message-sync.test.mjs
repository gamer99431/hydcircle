import { describe, expect, test } from 'bun:test';
import {
  applyMessageUpdate,
  mergeMessages,
  removeMessageById,
  upsertMessage,
} from './message-sync';

const A = 'user-a';
const B = 'user-b';

function msg(overrides = {}) {
  return {
    id: 'm1',
    sender_id: A,
    recipient_id: B,
    content: 'hello',
    media_url: null,
    media_type: null,
    is_request: true,
    read_at: null,
    created_at: '2026-12-29T08:00:00.000Z',
    ...overrides,
  };
}

describe('message realtime sync merge helpers', () => {
  test('deduplicates by id and sorts chronologically without mutating inputs', () => {
    const current = [msg({ id: 'm2', created_at: '2026-12-29T08:02:00.000Z' })];
    const incoming = [
      msg({ id: 'm1', created_at: '2026-12-29T08:01:00.000Z' }),
      msg({ id: 'm2', created_at: '2026-12-29T08:02:00.000Z', content: 'updated' }),
      msg({ id: 'm1', created_at: '2026-12-29T08:01:00.000Z' }),
    ];
    const merged = mergeMessages(current, incoming);
    expect(merged.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(merged.find((m) => m.id === 'm2')?.content).toBe('updated');
    expect(current).toHaveLength(1);
    expect(incoming).toHaveLength(3);
  });

  test('never clears read_at or reverts an accepted request on stale snapshots', () => {
    const read = msg({
      is_request: false,
      read_at: '2026-12-29T08:03:00.000Z',
    });
    const stale = msg({ is_request: true, read_at: null });
    const [merged] = mergeMessages([read], [stale]);
    expect(merged.is_request).toBe(false);
    expect(merged.read_at).toBe('2026-12-29T08:03:00.000Z');
    expect(merged).toBe(read);
  });

  test('applies live UPDATE patches for read receipts and request acceptance', () => {
    const request = msg();
    const readAt = '2026-12-29T08:05:00.000Z';
    let next = applyMessageUpdate([request], { id: 'm1', read_at: readAt });
    expect(next[0].read_at).toBe(readAt);
    expect(next[0].is_request).toBe(true);

    next = applyMessageUpdate(next, { id: 'm1', is_request: false });
    expect(next[0].is_request).toBe(false);
    expect(next[0].read_at).toBe(readAt);

    // A stale partial update cannot regress either monotonic field.
    const stale = applyMessageUpdate(next, {
      id: 'm1',
      is_request: true,
      read_at: null,
    });
    expect(stale).toBe(next);
  });

  test('adds full UPDATE rows for previously unseen messages and ignores partial gaps', () => {
    const complete = msg({ id: 'm9', is_request: false });
    expect(
      applyMessageUpdate([], complete).map((m) => m.id)
    ).toEqual(['m9']);
    expect(applyMessageUpdate([], { id: 'unknown', read_at: null })).toEqual(
      []
    );
  });

  test('insert dedupe keeps optimistic and realtime copies single', () => {
    const created = msg({ id: 'm3', is_request: false });
    const once = upsertMessage([], created);
    const twice = upsertMessage(once, { ...created });
    expect(twice).toHaveLength(1);
    expect(twice).toBe(once);
  });

  test('removes deleted messages by id', () => {
    const current = [msg({ id: 'm1' }), msg({ id: 'm2' })];
    const next = removeMessageById(current, 'm1');
    expect(next.map((m) => m.id)).toEqual(['m2']);
    expect(removeMessageById(next, 'missing')).toBe(next);
  });
});
