import { describe, expect, test } from 'bun:test';
import { countCityOnlineUsers } from './cities';
import { replyTarget, setReaction } from './comments';
import { detectInstallPlatform, LANDING_CONTENT } from './landing-utils';
import {
  formatStoryReplyDmContent,
  groupNotificationsByRecency,
  ONE_DAY_MS,
  toggleStoryLikeList,
} from './notifications-utils';
import {
  MAX_POST_MEDIA_ITEMS,
  normalizePostMediaItems,
  resolvePostFrameAspect,
  validateMultiMediaBatch,
} from './post-media';
import {
  deriveEffectivePresence,
  isEffectivelyOnline,
  PRESENCE_AWAY_WINDOW_MS,
  PRESENCE_ONLINE_WINDOW_MS,
} from './presence';

describe('Effective presence lifecycle & manual offline override', () => {
  const nowMs = Date.parse('2026-12-29T18:00:00.000Z');

  test('marks user online when presence_state is online and last_seen_at < 90s', () => {
    const profile = {
      presence_state: 'online',
      manual_offline: false,
      last_seen_at: new Date(nowMs - 45_000).toISOString(),
    };
    expect(deriveEffectivePresence(profile, nowMs)).toBe('online');
    expect(isEffectivelyOnline(profile, nowMs)).toBe(true);
  });

  test('transitions online user to away between 90s and 5 minutes without heartbeat', () => {
    const at95s = {
      presence_state: 'online',
      manual_offline: false,
      last_seen_at: new Date(nowMs - (PRESENCE_ONLINE_WINDOW_MS + 5_000)).toISOString(),
    };
    expect(deriveEffectivePresence(at95s, nowMs)).toBe('away');
    expect(isEffectivelyOnline(at95s, nowMs)).toBe(false);

    const backgroundedAway = {
      presence_state: 'away',
      manual_offline: false,
      last_seen_at: new Date(nowMs - 10_000).toISOString(),
    };
    expect(deriveEffectivePresence(backgroundedAway, nowMs)).toBe('away');
  });

  test('transitions user automatically to offline at >= 5 minutes of inactivity', () => {
    const staleDevice = {
      presence_state: 'online',
      manual_offline: false,
      last_seen_at: new Date(nowMs - PRESENCE_AWAY_WINDOW_MS).toISOString(),
    };
    expect(deriveEffectivePresence(staleDevice, nowMs)).toBe('offline');
    expect(isEffectivelyOnline(staleDevice, nowMs)).toBe(false);
  });

  test('manual_offline lock always forces offline and excludes user from green city count', () => {
    const lockedUser = {
      id: 'u1',
      active_city: 'hyderabad',
      joined_cities: ['hyderabad'],
      presence: 'online',
      presence_state: 'online',
      manual_offline: true,
      last_seen_at: new Date(nowMs - 5_000).toISOString(),
      is_suspended: false,
    };
    const activePeer = {
      id: 'u2',
      active_city: 'hyderabad',
      joined_cities: ['hyderabad'],
      presence: 'online',
      presence_state: 'online',
      manual_offline: false,
      last_seen_at: new Date(nowMs - 15_000).toISOString(),
      is_suspended: false,
    };

    expect(deriveEffectivePresence(lockedUser, nowMs)).toBe('offline');
    expect(
      countCityOnlineUsers({
        profilesById: { u1: lockedUser, u2: activePeer },
        currentProfile: lockedUser,
        city: 'hyderabad',
        nowMs,
      })
    ).toBe(1);
  });
});

describe('Multi-media validation & Instagram aspect ratios', () => {
  test('enforces max 10 items and rejects empty selections', () => {
    expect(MAX_POST_MEDIA_ITEMS).toBe(10);
    const empty = validateMultiMediaBatch(0, 0);
    expect(empty.ok).toBe(false);

    const tooMany = validateMultiMediaBatch(3, 8);
    expect(tooMany.ok).toBe(false);
    expect(tooMany.error).toContain('up to 10');

    const validTen = validateMultiMediaBatch(4, 6);
    expect(validTen).toEqual({ ok: true, total: 10 });
  });

  test('resolves single photo to 9:16 portrait and 2-10 media items to 1:1 square carousel', () => {
    expect(resolvePostFrameAspect([{ url: '/a.png', type: 'image' }])).toBe('9:16');
    expect(
      resolvePostFrameAspect([
        { url: '/a.png', type: 'image' },
        { url: '/b.png', type: 'image' },
      ])
    ).toBe('1:1');
    expect(
      resolvePostFrameAspect([
        { url: '/v1.mp4', type: 'video' },
        { url: '/v2.mp4', type: 'video' },
      ])
    ).toBe('1:1');
  });

  test('normalizes legacy single media_url posts seamlessly', () => {
    const legacyImagePost = {
      post_type: 'image',
      media_url: 'https://example.com/photo.jpg',
      media_type: 'image/jpeg',
    };
    const items = normalizePostMediaItems(legacyImagePost);
    expect(items).toHaveLength(1);
    expect(items[0]).toEqual({
      url: 'https://example.com/photo.jpg',
      type: 'image',
      aspect: '9:16',
      mime_type: 'image/jpeg',
    });
  });
});

describe('Notifications grouping, inline comment like/reply, and story like/reply helpers', () => {
  const nowMs = Date.parse('2026-12-29T18:00:00.000Z');

  test('groups notifications into Today (<24h) and Earlier (>=24h) newest-first', () => {
    const items = [
      {
        id: 'old-1',
        recipient_id: 'u1',
        actor_id: 'u2',
        kind: 'post_like',
        circle_id: null,
        message: '@ananya_ai liked your post',
        read_at: null,
        created_at: new Date(nowMs - (ONE_DAY_MS + 60_000)).toISOString(),
      },
      {
        id: 'new-1',
        recipient_id: 'u1',
        actor_id: 'u3',
        kind: 'post_comment',
        circle_id: null,
        message: '@karthik_dev commented on your post',
        read_at: null,
        created_at: new Date(nowMs - 120_000).toISOString(),
      },
    ];
    const grouped = groupNotificationsByRecency(items, nowMs);
    expect(grouped.today.map((n) => n.id)).toEqual(['new-1']);
    expect(grouped.earlier.map((n) => n.id)).toEqual(['old-1']);
  });

  test('supports inline comment heart reaction toggle and root parent_comment_id resolution', () => {
    const rootComment = {
      id: 'c-root',
      post_id: 'p1',
      parent_comment_id: null,
      author_id: 'u2',
      content: 'Great shot!',
      gif_url: null,
      created_at: '2026-12-29T17:00:00.000Z',
      updated_at: '2026-12-29T17:00:00.000Z',
      comment_reactions: [],
    };
    const liked = setReaction(
      rootComment.comment_reactions,
      { user_id: 'u1', emoji: '❤️' },
      true
    );
    expect(liked).toEqual([{ user_id: 'u1', emoji: '❤️' }]);
    const unliked = setReaction(liked, { user_id: 'u1', emoji: '❤️' }, false);
    expect(unliked).toEqual([]);

    const nestedReply = {
      ...rootComment,
      id: 'c-nested',
      parent_comment_id: 'c-root',
    };
    expect(replyTarget(rootComment, 'ananya_ai').parentId).toBe('c-root');
    expect(replyTarget(nestedReply, 'ananya_ai').parentId).toBe('c-root');
  });

  test('toggles story likes idempotently and formats story reply DM messages', () => {
    const first = toggleStoryLikeList([], 's1', 'u1', '2026-12-29T18:00:00.000Z');
    expect(first.liked).toBe(true);
    expect(first.nextLikes).toHaveLength(1);

    const second = toggleStoryLikeList(
      first.nextLikes,
      's1',
      'u1',
      '2026-12-29T18:01:00.000Z'
    );
    expect(second.liked).toBe(false);
    expect(second.nextLikes).toHaveLength(0);

    expect(formatStoryReplyDmContent('Chai break @ HITEC', 'Save me a cup!')).toBe(
      'Replied to your story (“Chai break @ HITEC”): Save me a cup!'
    );
    expect(formatStoryReplyDmContent('', 'Fire clip!')).toBe(
      'Replied to your story: Fire clip!'
    );
  });
});

describe('Flagship landing page OS detection & brand content assertions', () => {
  test('detects Android vs iOS/Safari install guide platform accurately', () => {
    expect(
      detectInstallPlatform(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36'
      )
    ).toBe('android');
    expect(
      detectInstallPlatform(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1'
      )
    ).toBe('ios');
    expect(detectInstallPlatform(undefined)).toBe('ios');
  });

  test('exposes flagship CityCircle branding, tagline, and #download-guide anchor', () => {
    expect(LANDING_CONTENT.brandName).toBe('CityCircle');
    expect(LANDING_CONTENT.tagline).toBe('Your City. Your Circle.');
    expect(LANDING_CONTENT.liveBadge).toBe('Hyderabad · Live');
    expect(LANDING_CONTENT.downloadGuideAnchor).toBe('#download-guide');
    expect(LANDING_CONTENT.reassuranceStrip).toContain('5-second install');
  });
});
