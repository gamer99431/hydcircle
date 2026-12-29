import { describe, expect, test } from 'bun:test';
import {
  addLayer,
  createNavModel,
  getNavDepth,
  handleBackToDepth,
  navigateTab,
} from './app-history-core';
import {
  applyApproveCircleJoinRequest,
  applyCircleVisibilityChange,
  CIRCLE_CATEGORY_FILTERS,
  DEFAULT_CIRCLE_JOIN_QUESTION,
  filterCirclesForDirectory,
  getCircleAccessState,
  groupCircleDiscussions,
  slugifyCircleName,
} from './circles';
import { countCityOnlineUsers, filterStoriesForFeed } from './cities';
import {
  applyGlobalSearchPrefix,
  parseGlobalSearchQuery,
  searchCommunitiesForPrefix,
  searchUsersForPrefix,
} from './search-utils';

describe('green city online count helper', () => {
  test('counts online active users strictly in target city and never returns NaN', () => {
    const profilesById = {
      u1: { id: 'u1', presence: 'online', active_city: 'hyderabad', joined_cities: ['hyderabad'] },
      u2: { id: 'u2', presence: 'online', active_city: 'bengaluru', joined_cities: ['bengaluru'] },
      u3: { id: 'u3', presence: 'away', active_city: 'hyderabad', joined_cities: ['hyderabad'] },
      u4: { id: 'u4', presence: 'online', is_suspended: true, active_city: 'hyderabad' },
      u5: { id: 'u5', presence: 'online', active_city: 'hyderabad', joined_cities: ['hyderabad'] },
    };

    const count = countCityOnlineUsers({
      profilesById,
      currentProfile: { id: 'u1', presence: 'online', active_city: 'hyderabad' },
      city: 'hyderabad',
      blockedIds: new Set(['u5']),
    });
    expect(count).toBe(1);
    expect(Number.isNaN(count)).toBe(false);

    const emptyCount = countCityOnlineUsers({
      profilesById: {},
      currentProfile: null,
      city: '',
    });
    expect(emptyCount).toBe(0);
    expect(Number.isNaN(emptyCount)).toBe(false);
  });
});

describe('dedicated @ / # global search prefix parsing & routing', () => {
  test('parses @ users, # communities, empty, and unprefixed queries', () => {
    expect(parseGlobalSearchQuery('')).toEqual({
      mode: 'empty',
      prefix: null,
      term: '',
      raw: '',
    });
    expect(parseGlobalSearchQuery('@Ananya_AI')).toEqual({
      mode: 'users',
      prefix: '@',
      term: 'ananya_ai',
      raw: '@Ananya_AI',
    });
    expect(parseGlobalSearchQuery('#biryani-hunt')).toEqual({
      mode: 'communities',
      prefix: '#',
      term: 'biryani-hunt',
      raw: '#biryani-hunt',
    });
    expect(parseGlobalSearchQuery('biryani')).toEqual({
      mode: 'unprefixed',
      prefix: null,
      term: 'biryani',
      raw: 'biryani',
    });
  });

  test('applyGlobalSearchPrefix applies or switches @ and # cleanly', () => {
    expect(applyGlobalSearchPrefix('', '@')).toBe('@');
    expect(applyGlobalSearchPrefix('', '#')).toBe('#');
    expect(applyGlobalSearchPrefix('biryani', '#')).toBe('#biryani');
    expect(applyGlobalSearchPrefix('ananya', '@')).toBe('@ananya');
    expect(applyGlobalSearchPrefix('@biryani', '#')).toBe('#biryani');
    expect(applyGlobalSearchPrefix('#ananya', '@')).toBe('@ananya');
  });

  test('searches @ users and # communities scoped appropriately', () => {
    const baseProfile = {
      avatar_url: null,
      avatar_icon: '🦊',
      interests: [],
      socials: {},
      is_private: false,
      dm_policy: 'request',
      status_text: '',
      role: 'member',
      is_suspended: false,
      profile_completed: true,
      last_seen_at: '2026-12-29T00:00:00.000Z',
      created_at: '2026-12-29T00:00:00.000Z',
    };
    const profilesById = {
      me: { ...baseProfile, id: 'me', username: 'luffyxroy', bio: 'Founder', presence: 'online', active_city: 'hyderabad' },
      u2: { ...baseProfile, id: 'u2', username: 'ananya_ai', bio: 'AI engineer', presence: 'online', active_city: 'hyderabad' },
      u3: { ...baseProfile, id: 'u3', username: 'karthik_dev', bio: 'Backend & biryani', presence: 'away', active_city: 'hyderabad' },
      u4: { ...baseProfile, id: 'u4', username: 'blocked_user', bio: 'AI', presence: 'online', active_city: 'hyderabad' },
    };

    const userMatches = searchUsersForPrefix({
      term: 'ananya',
      profilesById,
      currentUserId: 'me',
      activeCity: 'hyderabad',
      blockedIds: new Set(['u4']),
    });
    expect(userMatches.map((u) => u.username)).toEqual(['ananya_ai']);

    const channels = [
      { id: 'c1', city_slug: 'hyderabad', slug: 'biryani-hunt', name: 'Biryani Hunt', description: 'Best biryani', topic: 'food', created_by: null, created_at: '2026-01-01T00:00:00.000Z' },
      { id: 'c2', city_slug: 'bengaluru', slug: 'blr-coffee', name: 'BLR Coffee', description: 'Filter coffee', topic: 'food', created_by: null, created_at: '2026-01-01T00:00:00.000Z' },
    ];
    const posts = [
      { id: 'p1', city_slug: 'hyderabad', author_id: 'u2', visibility: 'public', hashtags: ['biryani-hunt', 'midnight-chai'] },
      { id: 'p2', city_slug: 'hyderabad', author_id: 'u3', visibility: 'public', hashtags: ['biryani-hunt'] },
      { id: 'p3', city_slug: 'hyderabad', author_id: 'u2', visibility: 'private', hashtags: ['biryani-hunt'] },
    ];

    const commMatches = searchCommunitiesForPrefix({
      term: '',
      channels,
      posts,
      activeCity: 'hyderabad',
    });
    expect(commMatches.map((c) => [c.slug, c.postCount])).toEqual([
      ['biryani-hunt', 2],
      ['midnight-chai', 1],
    ]);
  });
});

describe('Public vs Followers-Only 24h stories filtering', () => {
  const nowMs = Date.parse('2026-12-29T12:00:00.000Z');
  const futureIso = '2026-12-30T12:00:00.000Z';
  const expiredIso = '2026-12-28T12:00:00.000Z';

  const stories = [
    { id: 'pub-hyd', city_slug: 'hyderabad', author_id: 'stranger', visibility: 'public', expires_at: futureIso, created_at: '2026-12-29T09:00:00.000Z' },
    { id: 'pub-blr', city_slug: 'bengaluru', author_id: 'stranger', visibility: 'public', expires_at: futureIso, created_at: '2026-12-29T09:05:00.000Z' },
    { id: 'pub-priv-acct', city_slug: 'hyderabad', author_id: 'private_nonfollowed', visibility: 'public', expires_at: futureIso, created_at: '2026-12-29T09:10:00.000Z' },
    { id: 'fol-followed', city_slug: 'hyderabad', author_id: 'followed_peer', visibility: 'followers', expires_at: futureIso, created_at: '2026-12-29T09:15:00.000Z' },
    { id: 'fol-unfollowed', city_slug: 'hyderabad', author_id: 'stranger', visibility: 'followers', expires_at: futureIso, created_at: '2026-12-29T09:20:00.000Z' },
    { id: 'fol-own', city_slug: 'hyderabad', author_id: 'me', visibility: 'followers', expires_at: futureIso, created_at: '2026-12-29T09:25:00.000Z' },
    { id: 'fol-expired', city_slug: 'hyderabad', author_id: 'followed_peer', visibility: 'followers', expires_at: expiredIso, created_at: '2026-12-28T09:00:00.000Z' },
  ];

  const profilesById = {
    private_nonfollowed: { is_private: true },
    stranger: { is_private: false },
    followed_peer: { is_private: true },
  };

  test('For You tab shows only active-city non-expired public stories from unlocked authors', () => {
    const forYou = filterStoriesForFeed({
      stories,
      tabVisibility: 'public',
      activeCity: 'hyderabad',
      currentUserId: 'me',
      acceptedFollowingIds: new Set(['followed_peer']),
      profilesById,
      nowMs,
    });
    expect(forYou.map((s) => s.id)).toEqual(['pub-hyd']);
  });

  test('Following tab shows only non-expired followers stories from self and accepted followings', () => {
    const following = filterStoriesForFeed({
      stories,
      tabVisibility: 'followers',
      activeCity: 'hyderabad',
      currentUserId: 'me',
      acceptedFollowingIds: new Set(['followed_peer']),
      profilesById,
      nowMs,
    });
    expect(following.map((s) => s.id)).toEqual(['fol-followed', 'fol-own']);
  });
});

describe('Circles visibility, join applications, discussions isolation, and Admin Portal', () => {
  const pubCircle = {
    id: 'c-pub',
    city_slug: 'hyderabad',
    name: 'Deccan Riders',
    slug: 'deccan-riders',
    category: 'Bike Rides',
    description: 'Sunday dawn hill rides',
    visibility: 'public',
    join_question: DEFAULT_CIRCLE_JOIN_QUESTION,
    member_count: 1,
    created_by: 'admin-1',
    created_at: '2026-12-29T08:00:00.000Z',
  };

  const privCircle = {
    id: 'c-priv',
    city_slug: 'hyderabad',
    name: 'Jubilee Secret Rooftop',
    slug: 'jubilee-secret-rooftop',
    category: 'Parties',
    description: 'Invite-only vinyl mixers',
    visibility: 'private',
    join_question: 'Why do you want to join this circle?',
    member_count: 1,
    created_by: 'admin-1',
    created_at: '2026-12-29T09:00:00.000Z',
  };

  test('directory filters by city_slug, category pills, and dedicated search query', () => {
    expect(CIRCLE_CATEGORY_FILTERS).toEqual([
      'All',
      'Bike Rides',
      'Events',
      'Parties',
      'Companies & Jobs',
      'Sports',
      'Food & Chai',
    ]);

    const otherCity = { ...pubCircle, id: 'c-blr', city_slug: 'bengaluru' };
    const allHyd = filterCirclesForDirectory(
      [pubCircle, privCircle, otherCity],
      { citySlug: 'hyderabad', category: 'All', query: '' }
    );
    expect(allHyd.map((c) => c.id)).toEqual(['c-priv', 'c-pub']);

    const partiesOnly = filterCirclesForDirectory([pubCircle, privCircle], {
      citySlug: 'hyderabad',
      category: 'Parties',
    });
    expect(partiesOnly.map((c) => c.id)).toEqual(['c-priv']);

    const bySearch = filterCirclesForDirectory([pubCircle, privCircle], {
      citySlug: 'hyderabad',
      query: 'dawn hill',
    });
    expect(bySearch.map((c) => c.id)).toEqual(['c-pub']);
  });

  test('slugifyCircleName deduplicates within city', () => {
    const used = new Set(['sunday-riders']);
    expect(slugifyCircleName('Sunday Riders!', used)).toBe('sunday-riders-2');
  });

  test('enforces Public instant join vs Private application lock and Admin approval unlock', () => {
    const initialMembers = [
      { circle_id: 'c-pub', user_id: 'admin-1', role: 'admin', joined_at: '2026-12-29T08:00:00.000Z' },
      { circle_id: 'c-priv', user_id: 'admin-1', role: 'admin', joined_at: '2026-12-29T09:00:00.000Z' },
    ];

    // Public circle non-member can read discussions, cannot post yet, CTA is join_public
    const pubVisitor = getCircleAccessState({
      circle: pubCircle,
      userId: 'applicant-1',
      members: initialMembers,
      joinRequests: [],
    });
    expect(pubVisitor.canReadDiscussions).toBe(true);
    expect(pubVisitor.canPostDiscussions).toBe(false);
    expect(pubVisitor.ctaState).toBe('join_public');

    // Private circle non-member CANNOT read discussions, CTA is apply_private
    const privVisitor = getCircleAccessState({
      circle: privCircle,
      userId: 'applicant-1',
      members: initialMembers,
      joinRequests: [],
    });
    expect(privVisitor.canReadDiscussions).toBe(false);
    expect(privVisitor.canPostDiscussions).toBe(false);
    expect(privVisitor.ctaState).toBe('apply_private');

    // Pending application -> CTA becomes pending, discussions stay locked
    const pendingReq = {
      id: 'req-1',
      circle_id: 'c-priv',
      user_id: 'applicant-1',
      answer: 'Love vinyl house sets in Jubilee Hills!',
      status: 'pending',
      created_at: '2026-12-29T10:00:00.000Z',
      reviewed_at: null,
    };
    const privPending = getCircleAccessState({
      circle: privCircle,
      userId: 'applicant-1',
      members: initialMembers,
      joinRequests: [pendingReq],
    });
    expect(privPending.ctaState).toBe('pending');
    expect(privPending.canReadDiscussions).toBe(false);

    // Admin approves request -> applicant becomes member, discussions unlock, notification emitted
    const approvedState = applyApproveCircleJoinRequest({
      circles: [pubCircle, privCircle],
      members: initialMembers,
      joinRequests: [pendingReq],
      notifications: [],
      requestId: 'req-1',
      actorId: 'admin-1',
      nowIso: '2026-12-29T10:05:00.000Z',
    });

    expect(approvedState.joinRequests[0].status).toBe('approved');
    expect(
      approvedState.circles.find((c) => c.id === 'c-priv')?.member_count
    ).toBe(2);
    expect(approvedState.notifications[0].message).toBe(
      'Your request to join Jubilee Secret Rooftop was approved'
    );

    const privApproved = getCircleAccessState({
      circle: approvedState.circles.find((c) => c.id === 'c-priv'),
      userId: 'applicant-1',
      members: approvedState.members,
      joinRequests: approvedState.joinRequests,
    });
    expect(privApproved.isMember).toBe(true);
    expect(privApproved.ctaState).toBe('joined');
    expect(privApproved.canReadDiscussions).toBe(true);
    expect(privApproved.canPostDiscussions).toBe(true);
  });

  test('switching Private circle to Public auto-approves all pending join requests', () => {
    const switched = applyCircleVisibilityChange({
      circles: [privCircle],
      members: [
        { circle_id: 'c-priv', user_id: 'admin-1', role: 'admin', joined_at: '2026-12-29T09:00:00.000Z' },
      ],
      joinRequests: [
        {
          id: 'req-a',
          circle_id: 'c-priv',
          user_id: 'user-a',
          answer: 'Count me in!',
          status: 'pending',
          created_at: '2026-12-29T10:00:00.000Z',
          reviewed_at: null,
        },
      ],
      notifications: [],
      circleId: 'c-priv',
      nextVisibility: 'public',
      actorId: 'admin-1',
      nowIso: '2026-12-29T11:00:00.000Z',
    });

    expect(switched.circles[0].visibility).toBe('public');
    expect(switched.circles[0].member_count).toBe(2);
    expect(switched.joinRequests[0].status).toBe('approved');
    expect(switched.members.some((m) => m.user_id === 'user-a')).toBe(true);
    expect(switched.notifications[0].kind).toBe('circle_join_approved');
  });

  test('circle discussions group strictly by circle_id with threaded replies', () => {
    const discussions = [
      { id: 'd1', circle_id: 'c-priv', parent_id: null, user_id: 'admin-1', content: 'Root 1', gif_url: null, created_at: '2026-12-29T10:00:00.000Z' },
      { id: 'd2', circle_id: 'c-priv', parent_id: 'd1', user_id: 'user-a', content: 'Reply 1', gif_url: null, created_at: '2026-12-29T10:05:00.000Z' },
      { id: 'd3', circle_id: 'c-pub', parent_id: null, user_id: 'admin-1', content: 'Other circle', gif_url: null, created_at: '2026-12-29T10:10:00.000Z' },
    ];
    const threads = groupCircleDiscussions(discussions, 'c-priv');
    expect(threads.length).toBe(1);
    expect(threads[0].root.id).toBe('d1');
    expect(threads[0].replies.map((r) => r.id)).toEqual(['d2']);
  });
});

describe('mobile Back navigation with Circles & Global Search', () => {
  test('unwinds Circle Admin -> Circle Detail -> Circles tab -> Home cleanly', () => {
    let state = createNavModel();
    state = navigateTab(state, 'circles');
    state = addLayer(state, 'circle-detail');
    state = addLayer(state, 'circle-admin');
    expect(getNavDepth(state)).toBe(3);

    let step = handleBackToDepth(state, 2, 1000);
    expect(step.closedLayerIds).toEqual(['circle-admin']);
    expect(step.state.activeTab).toBe('circles');

    step = handleBackToDepth(step.state, 1, 1500);
    expect(step.closedLayerIds).toEqual(['circle-detail']);
    expect(step.state.activeTab).toBe('circles');

    step = handleBackToDepth(step.state, 0, 2000);
    expect(step.state.activeTab).toBe('public');
  });
});
