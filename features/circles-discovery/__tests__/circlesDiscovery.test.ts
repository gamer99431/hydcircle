// @ts-expect-error bun:test is provided by the Bun test runner at runtime.
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import {
  act,
  createElement as h,
  type ComponentType,
  type ReactElement,
} from 'react';
import { createRoot } from 'react-dom/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  AppHistoryProvider,
  useAppHistoryController,
} from '@/lib/use-app-history';
import type { CircleDiscussion, CircleMember } from '@/lib/types';
import {
  CIRCLES_DISCOVERY_DEBOUNCE_MS,
  INTEREST_SIGNALS_STORAGE_KEY,
  RECENCY_HALF_LIFE_DAYS,
  SIGNAL_WEIGHTS,
  CirclesDiscoveryScreen,
  formatMemberCount,
  getJoinedCirclesInSnapshot,
  getSignalBaseWeight,
  rankSuggestedCircles,
  readLocalInterestSignals,
  recencyDecay,
  recordCircleInterestSignal,
  searchCirclesInSnapshot,
  signalDecayWeight,
  toggleCircleMembership,
  useCirclesDiscovery,
  type CircleInterestSignal,
  type CircleMembershipRunner,
  type CircleSearchRunner,
  type DiscoveryCircle,
  type SignalType,
  type ToggleCircleMembershipInput,
  type ToggleCircleMembershipResult,
  type UseCirclesDiscoveryOptions,
} from '../index';

const NOW = Date.parse('2026-12-31T12:00:00.000Z');
const NOW_ISO = new Date(NOW).toISOString();
const DAY_MS = 24 * 60 * 60 * 1000;

function makeCircle(overrides: Partial<DiscoveryCircle> = {}): DiscoveryCircle {
  const id = overrides.id ?? 'c-default';
  return {
    id,
    city_slug: 'hyderabad',
    name: `Circle ${id}`,
    slug: id,
    category: 'Events',
    description: 'A local circle',
    visibility: 'public',
    join_question: '',
    member_count: 10,
    created_by: 'someone-else',
    created_at: new Date(NOW - 30 * DAY_MS).toISOString(),
    updated_at: new Date(NOW - 2 * DAY_MS).toISOString(),
    ...overrides,
  };
}

function makeSignal(
  overrides: Partial<CircleInterestSignal> & {
    signal_type: SignalType;
  }
): CircleInterestSignal {
  return {
    user_id: 'u1',
    city_slug: 'hyderabad',
    created_at: NOW_ISO,
    weight: SIGNAL_WEIGHTS[overrides.signal_type],
    ...overrides,
  };
}

function makeMember(
  circleId: string,
  userId = 'u1',
  joinedAt = NOW_ISO
): CircleMember {
  return {
    circle_id: circleId,
    user_id: userId,
    role: 'member',
    joined_at: joinedAt,
  };
}

function wait(ms: number) {
  return new Promise((resolve) => happyWindow.setTimeout(resolve, ms));
}

let happyWindow: Window;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  happyWindow = new Window({ url: 'https://example.org/' });
  happyWindow.localStorage.clear();
  const globals = globalThis as Record<string, unknown>;
  globals.window = happyWindow;
  globals.document = happyWindow.document;
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(happyWindow.document.body as unknown as Document);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  happyWindow.close();
  const globals = globalThis as Record<string, unknown>;
  delete globals.window;
  delete globals.document;
  delete globals.IS_REACT_ACT_ENVIRONMENT;
});

const find = (selector: string) =>
  document.querySelector(selector) as HTMLElement | null;
const all = (selector: string) =>
  Array.from(document.querySelectorAll(selector)) as HTMLElement[];

function renderElement(element: ReactElement) {
  return act(async () => {
    root.render(element);
  });
}

function renderComponent<P extends object>(
  Component: ComponentType<P>,
  props: P
) {
  return renderElement(h(Component, props));
}

function changeInput(input: HTMLInputElement, value: string) {
  return act(async () => {
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value'
    )?.set;
    if (setter) setter.call(input, value);
    else input.value = value;
    input.dispatchEvent(
      new happyWindow.Event('input', { bubbles: true }) as unknown as Event
    );
  });
}

async function waitForDebouncedSearch(ms = 280) {
  await act(async () => {
    await wait(ms);
  });
}

describe('signal weights, recency decay and formatting', () => {
  test('enforces the join > like > search > view weight hierarchy', () => {
    expect(SIGNAL_WEIGHTS).toEqual({
      join: 4.0,
      like: 2.5,
      search: 2.0,
      view: 1.0,
    });
    const signals = (
      ['join', 'like', 'search', 'view'] as const
    ).map((signalType) =>
      makeSignal({ signal_type: signalType, weight: 1.0 })
    );
    expect(signals.map(getSignalBaseWeight)).toEqual([4, 2.5, 2, 1]);
    expect(signals.map((signal) => signalDecayWeight(signal, NOW))).toEqual([
      4, 2.5, 2, 1,
    ]);
  });

  test('decays signals with a 14-day exponential half-life', () => {
    expect(RECENCY_HALF_LIFE_DAYS).toBe(14);
    expect(recencyDecay(NOW_ISO, NOW)).toBeCloseTo(1, 10);
    expect(recencyDecay(NOW - 14 * DAY_MS, NOW)).toBeCloseTo(0.5, 10);
    expect(recencyDecay(NOW - 28 * DAY_MS, NOW)).toBeCloseTo(0.25, 10);
    expect(recencyDecay(NOW + 5 * DAY_MS, NOW)).toBe(1);

    const freshView = makeSignal({ signal_type: 'view' });
    const twoWeekJoin = makeSignal({
      signal_type: 'join',
      created_at: new Date(NOW - 14 * DAY_MS).toISOString(),
    });
    const twoWeekLike = makeSignal({
      signal_type: 'like',
      created_at: new Date(NOW - 14 * DAY_MS).toISOString(),
    });
    expect(signalDecayWeight(freshView, NOW)).toBeCloseTo(1, 10);
    expect(signalDecayWeight(twoWeekJoin, NOW)).toBeCloseTo(2, 10);
    expect(signalDecayWeight(twoWeekLike, NOW)).toBeCloseTo(1.25, 10);
    expect(signalDecayWeight(twoWeekJoin, NOW)).toBeGreaterThan(
      signalDecayWeight(freshView, NOW)
    );
  });

  test('formats compact member counts with K/M suffixes', () => {
    expect(formatMemberCount(0)).toBe('0');
    expect(formatMemberCount(42)).toBe('42');
    expect(formatMemberCount(999)).toBe('999');
    expect(formatMemberCount(1000)).toBe('1K');
    expect(formatMemberCount(1200)).toBe('1.2K');
    expect(formatMemberCount(1_200_000)).toBe('1.2M');
  });
});

describe('deterministic interest-inferred suggestions', () => {
  const circles = [
    makeCircle({
      id: 'c-ai',
      name: 'Hyderabad AI Builders',
      slug: 'hyderabad-ai-builders',
      category: 'Events',
      description: 'Weekly AI and robotics meetups',
      member_count: 42,
    }),
    makeCircle({
      id: 'c-food',
      name: 'Biryani Hunters',
      slug: 'biryani-hunters',
      category: 'Food & Chai',
      description: 'Food lovers across town',
      member_count: 1200,
    }),
    makeCircle({
      id: 'c-sports',
      name: 'Morning Cricket',
      slug: 'morning-cricket',
      category: 'Sports',
      description: 'Weekend cricket matches',
      member_count: 5000,
    }),
  ];

  test('category and keyword affinity outweigh larger unrelated circles', () => {
    const signals = [
      makeSignal({
        signal_type: 'search',
        category: 'Events',
        keyword: 'robotics',
      }),
    ];
    const ranked = rankSuggestedCircles(circles, {
      activeCity: 'hyderabad',
      currentUserId: 'u1',
      signals,
      nowMs: NOW,
    });
    expect(ranked.map((circle) => circle.id)).toEqual([
      'c-ai',
      'c-sports',
      'c-food',
    ]);
    expect(ranked[0].reason).toBe('Matches your interests');
    expect(ranked[0].affinityScore).toBeGreaterThan(0);
    expect(ranked[0].matchedCategories).toContain('Events');
    expect(ranked[0].matchedKeywords).toContain('robotics');
    expect(ranked[1].reason).toBe('Popular in Hyderabad');
    expect(ranked[1].affinityScore).toBe(0);

    const keywordOnly = rankSuggestedCircles(circles, {
      activeCity: 'hyderabad',
      currentUserId: 'u1',
      signals: [
        makeSignal({
          signal_type: 'view',
          keyword: 'robotics',
        }),
      ],
      nowMs: NOW,
    });
    expect(keywordOnly[0].id).toBe('c-ai');
    expect(keywordOnly[0].reason).toBe('Matches your interests');
  });

  test('recency decay changes suggestion priority for identical signal types', () => {
    const recent = [
      makeCircle({
        id: 'c-recent-hit',
        name: 'Recent Robotics Club',
        slug: 'recent-robotics-club',
        description: 'Robotics builders',
        member_count: 20,
      }),
      makeCircle({
        id: 'c-old-hit',
        name: 'Old Robotics Club',
        slug: 'old-robotics-club',
        description: 'Robotics builders',
        member_count: 20,
      }),
    ];
    const ranked = rankSuggestedCircles(recent, {
      activeCity: 'hyderabad',
      currentUserId: 'u1',
      nowMs: NOW,
      signals: [
        makeSignal({
          signal_type: 'search',
          keyword: 'robotics',
          circle_id: 'c-recent-hit',
          created_at: NOW_ISO,
        }),
        makeSignal({
          signal_type: 'search',
          keyword: 'robotics',
          circle_id: 'c-old-hit',
          created_at: new Date(NOW - 56 * DAY_MS).toISOString(),
        }),
      ],
    });
    expect(ranked.map((circle) => circle.id)).toEqual([
      'c-recent-hit',
      'c-old-hit',
    ]);
  });

  test('cold-start fallback ranks by member count then recent activity', () => {
    const coldCircles = [
      makeCircle({
        id: 'c-small',
        member_count: 120,
        updated_at: NOW_ISO,
      }),
      makeCircle({
        id: 'c-large-old',
        member_count: 5000,
        updated_at: new Date(NOW - 60 * DAY_MS).toISOString(),
      }),
      makeCircle({
        id: 'c-large-new',
        member_count: 5000,
        updated_at: new Date(NOW - DAY_MS).toISOString(),
      }),
    ];
    const ranked = rankSuggestedCircles(coldCircles, {
      activeCity: 'hyderabad',
      currentUserId: 'u1',
      signals: [],
      nowMs: NOW,
    });
    expect(ranked.map((circle) => circle.id)).toEqual([
      'c-large-new',
      'c-large-old',
      'c-small',
    ]);
    expect(ranked.every((circle) => circle.reason === 'Popular in Hyderabad')).toBe(
      true
    );
  });

  test('strictly isolates active city and excludes mature circles unless enabled', () => {
    const mixed = [
      makeCircle({
        id: 'c-hyd',
        name: 'Hyderabad Events',
        slug: 'hyderabad-events',
        member_count: 20,
      }),
      makeCircle({
        id: 'c-blr',
        city_slug: 'bengaluru',
        name: 'Bengaluru Events',
        slug: 'bengaluru-events',
        member_count: 9000,
      }),
      makeCircle({
        id: 'c-mature',
        name: 'After Dark Events',
        slug: 'after-dark-events',
        member_count: 8000,
        is_mature: true,
      }),
      makeCircle({
        id: 'c-age',
        name: '18 Plus Events',
        slug: '18-plus-events',
        member_count: 7000,
        is_18_plus: true,
      }),
    ];
    const rankedHyd = rankSuggestedCircles(mixed, {
      activeCity: 'hyderabad',
      currentUserId: 'u1',
      nowMs: NOW,
      signals: [
        makeSignal({
          signal_type: 'join',
          city_slug: 'bengaluru',
          circle_id: 'c-blr',
        }),
      ],
    });
    expect(rankedHyd.map((circle) => circle.id)).toEqual(['c-hyd']);

    const rankedBlr = rankSuggestedCircles(mixed, {
      activeCity: 'bengaluru',
      currentUserId: 'u1',
      nowMs: NOW,
    });
    expect(rankedBlr.map((circle) => circle.id)).toEqual(['c-blr']);

    const matureEnabled = rankSuggestedCircles(mixed, {
      activeCity: 'hyderabad',
      currentUserId: 'u1',
      nowMs: NOW,
      showMatureContent: true,
    });
    expect(matureEnabled.map((circle) => circle.id)).toEqual([
      'c-mature',
      'c-age',
      'c-hyd',
    ]);

    const viewerEnabled = rankSuggestedCircles(mixed, {
      activeCity: 'hyderabad',
      currentUserId: 'u1',
      nowMs: NOW,
      viewer: { show_mature_content: true },
    });
    expect(viewerEnabled.map((circle) => circle.id)).toContain('c-mature');

    const searchResults = searchCirclesInSnapshot(mixed, 'events', {
      activeCity: 'hyderabad',
      showMatureContent: false,
    });
    expect(searchResults.map((circle) => circle.id)).toEqual(['c-hyd']);
    const matureSearch = searchCirclesInSnapshot(mixed, 'events', {
      activeCity: 'hyderabad',
      showMatureContent: true,
    });
    expect(matureSearch.map((circle) => circle.id)).toEqual([
      'c-mature',
      'c-age',
      'c-hyd',
    ]);
  });

  test('excludes joined circles (members, creators and explicit flags) from suggestions', () => {
    const allCircles = [
      makeCircle({ id: 'c-member', created_by: 'other' }),
      makeCircle({ id: 'c-creator', created_by: 'u1' }),
      makeCircle({ id: 'c-open', created_by: 'other' }),
      makeCircle({
        id: 'c-flagged',
        created_by: 'other',
        isJoined: true,
      }),
    ];
    const ranked = rankSuggestedCircles(allCircles, {
      activeCity: 'hyderabad',
      currentUserId: 'u1',
      circleMembers: [makeMember('c-member')],
      signals: [
        makeSignal({
          signal_type: 'join',
          circle_id: 'c-member',
          category: 'Events',
        }),
      ],
      nowMs: NOW,
    });
    expect(ranked.map((circle) => circle.id)).toEqual(['c-open']);
  });

  test('sorts joined circles by pin, then recent activity and join order', () => {
    const joinedCircles = [
      makeCircle({
        id: 'c-pinned',
        slug: 'pinned',
        created_at: new Date(NOW - 90 * DAY_MS).toISOString(),
        updated_at: new Date(NOW - 90 * DAY_MS).toISOString(),
      }),
      makeCircle({
        id: 'c-active',
        slug: 'active',
        created_at: new Date(NOW - 60 * DAY_MS).toISOString(),
        updated_at: new Date(NOW - 60 * DAY_MS).toISOString(),
      }),
      makeCircle({
        id: 'c-recent-join',
        slug: 'recent-join',
        created_at: new Date(NOW - 60 * DAY_MS).toISOString(),
        updated_at: new Date(NOW - 60 * DAY_MS).toISOString(),
      }),
    ];
    const members = [
      makeMember('c-pinned', 'u1', new Date(NOW - 20 * DAY_MS).toISOString()),
      makeMember('c-active', 'u1', new Date(NOW - 5 * DAY_MS).toISOString()),
      makeMember(
        'c-recent-join',
        'u1',
        new Date(NOW - 1 * DAY_MS).toISOString()
      ),
    ];
    const discussions: CircleDiscussion[] = [
      {
        id: 'd-1',
        circle_id: 'c-active',
        parent_id: null,
        user_id: 'u2',
        content: 'Fresh activity',
        gif_url: null,
        created_at: new Date(NOW - 60 * 60 * 1000).toISOString(),
      },
    ];
    const ordered = getJoinedCirclesInSnapshot(joinedCircles, members, {
      activeCity: 'hyderabad',
      currentUserId: 'u1',
      discussions,
      pinnedCircleIds: ['c-pinned'],
      nowMs: NOW,
    });
    expect(ordered.map((circle) => circle.id)).toEqual([
      'c-pinned',
      'c-active',
      'c-recent-join',
    ]);
    expect(ordered.every((circle) => circle.isJoined === true)).toBe(true);
  });
});

describe('discovery service and signal recording', () => {
  function insertClient(
    handler: (
      table: string,
      row: Record<string, unknown>
    ) => Promise<{ error: { message: string } | null }>
  ): SupabaseClient {
    return {
      from(table: string) {
        return {
          insert(row: Record<string, unknown>) {
            return handler(table, row);
          },
        };
      },
    } as unknown as SupabaseClient;
  }

  test('falls back to local storage for offline or local-preview signals', async () => {
    const localResult = await recordCircleInterestSignal(
      {
        user_id: 'u1',
        city_slug: 'hyderabad',
        signal_type: 'view',
        circle_id: 'c-1',
        category: 'Events',
        created_at: NOW_ISO,
      },
      { isLocalPreview: true }
    );
    expect(localResult).toBe(true);
    const stored = readLocalInterestSignals(undefined, {
      userId: 'u1',
      citySlug: 'hyderabad',
    });
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      user_id: 'u1',
      city_slug: 'hyderabad',
      signal_type: 'view',
      circle_id: 'c-1',
      category: 'Events',
      weight: 1,
      created_at: NOW_ISO,
    });

    let insertCalls = 0;
    const offlineResult = await recordCircleInterestSignal(
      {
        userId: 'u1',
        citySlug: 'hyderabad',
        signalType: 'like',
        circleId: 'c-2',
        category: 'Sports',
      },
      {
        isOnline: false,
        isAuthenticated: true,
        storage: happyWindow.localStorage,
        client: insertClient(async () => {
          insertCalls += 1;
          return { error: null };
        }),
      }
    );
    expect(offlineResult).toBe(true);
    expect(insertCalls).toBe(0);
    expect(
      readLocalInterestSignals(happyWindow.localStorage, { userId: 'u1' })
    ).toHaveLength(2);

    const unauthenticatedResult = await recordCircleInterestSignal(
      {
        signal_type: 'search',
        keyword: 'chai',
        created_at: NOW_ISO,
      },
      {
        isOnline: true,
        isAuthenticated: false,
        client: insertClient(async () => {
          insertCalls += 1;
          return { error: null };
        }),
      }
    );
    expect(unauthenticatedResult).toBe(true);
    expect(insertCalls).toBe(0);
    expect(
      readLocalInterestSignals(undefined, { userId: 'local-user' })[0]
    ).toMatchObject({
      signal_type: 'search',
      keyword: 'chai',
      weight: 2,
    });
  });

  test('toggles circle membership through Supabase with abort support', async () => {
    const operations: string[] = [];
    let insertedRow: Record<string, unknown> | null = null;
    const client = {
      from(table: string) {
        expect(table).toBe('circle_members');
        return {
          insert(row: Record<string, unknown>) {
            operations.push('insert');
            insertedRow = row;
            return {
              select() {
                return {
                  async single() {
                    return {
                      data: {
                        circle_id: row.circle_id,
                        user_id: row.user_id,
                        role: 'member',
                        joined_at: NOW_ISO,
                      },
                      error: null,
                    };
                  },
                };
              },
            };
          },
          delete() {
            operations.push('delete');
            return {
              eq(column: string, value: string) {
                operations.push(`${column}=${value}`);
                return {
                  async eq(nextColumn: string, nextValue: string) {
                    operations.push(`${nextColumn}=${nextValue}`);
                    return { error: null };
                  },
                };
              },
            };
          },
        };
      },
    } as unknown as SupabaseClient;

    const joined = await toggleCircleMembership({
      circleId: 'c-1',
      userId: 'u1',
      join: true,
      client,
    });
    expect(joined).toEqual({
      joined: true,
      member: {
        circle_id: 'c-1',
        user_id: 'u1',
        role: 'member',
        joined_at: NOW_ISO,
      },
    });
    expect(insertedRow).toMatchObject({
      circle_id: 'c-1',
      user_id: 'u1',
      role: 'member',
    });

    const left = await toggleCircleMembership({
      circleId: 'c-1',
      userId: 'u1',
      join: false,
      client,
    });
    expect(left).toEqual({ joined: false });
    expect(operations).toEqual([
      'insert',
      'delete',
      'circle_id=c-1',
      'user_id=u1',
    ]);

    const aborted = new AbortController();
    aborted.abort();
    await expect(
      toggleCircleMembership({
        circleId: 'c-1',
        userId: 'u1',
        join: true,
        client,
        signal: aborted.signal,
      })
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  test('persists authenticated signals to Supabase and sanitizes fields', async () => {
    const inserted: Array<{ table: string; row: Record<string, unknown> }> = [];
    const result = await recordCircleInterestSignal(
      {
        user_id: 'u1',
        city_slug: 'hyderabad',
        signal_type: 'like',
        circle_id: 'c-1',
        category: 'Events',
        keyword: '  @AI   Meetups ',
        created_at: NOW_ISO,
      },
      {
        isOnline: true,
        isAuthenticated: true,
        isLocalPreview: false,
        storage: happyWindow.localStorage,
        client: insertClient(async (table, row) => {
          inserted.push({ table, row });
          return { error: null };
        }),
      }
    );
    expect(result).toBe(true);
    expect(inserted).toHaveLength(1);
    expect(inserted[0].table).toBe('circle_interest_signals');
    expect(inserted[0].row).toMatchObject({
      user_id: 'u1',
      city_slug: 'hyderabad',
      signal_type: 'like',
      category: 'Events',
      keyword: 'ai meetups',
      circle_id: 'c-1',
      weight: 2.5,
      created_at: NOW_ISO,
    });
    expect(happyWindow.localStorage.getItem(INTEREST_SIGNALS_STORAGE_KEY)).toBeNull();
  });

  test('falls back locally when the Supabase insert fails or throws', async () => {
    const errorResult = await recordCircleInterestSignal(
      {
        user_id: 'u1',
        city_slug: 'hyderabad',
        signal_type: 'search',
        keyword: 'chai',
        created_at: NOW_ISO,
      },
      {
        isOnline: true,
        isAuthenticated: true,
        client: insertClient(async () => ({
          error: { message: 'permission denied' },
        })),
      }
    );
    expect(errorResult).toBe(true);
    expect(
      readLocalInterestSignals(undefined, { userId: 'u1' })[0]
    ).toMatchObject({
      signal_type: 'search',
      keyword: 'chai',
      weight: 2,
    });

    const throwResult = await recordCircleInterestSignal(
      {
        user_id: 'u1',
        city_slug: 'hyderabad',
        signal_type: 'join',
        circle_id: 'c-9',
        created_at: NOW_ISO,
      },
      {
        isOnline: true,
        isAuthenticated: true,
        client: insertClient(async () => {
          throw new Error('network down');
        }),
      }
    );
    expect(throwResult).toBe(true);
    expect(
      readLocalInterestSignals(undefined, { userId: 'u1' }).some(
        (signal) => signal.signal_type === 'join' && signal.circle_id === 'c-9'
      )
    ).toBe(true);
  });
});

describe('CirclesDiscoveryScreen UI and search', () => {
  const circles = [
    makeCircle({
      id: 'c-ai',
      name: 'Hyderabad AI Builders',
      slug: 'hyderabad-ai-builders',
      category: 'Events',
      description: 'Weekly AI and robotics meetups',
      member_count: 42,
    }),
    makeCircle({
      id: 'c-big',
      name: 'Biryani Hunters',
      slug: 'biryani-hunters',
      category: 'Food & Chai',
      description: 'Food lovers across town',
      member_count: 1200,
    }),
    makeCircle({
      id: 'c-blr',
      city_slug: 'bengaluru',
      name: 'Bengaluru AI Builders',
      slug: 'bengaluru-ai-builders',
      category: 'Events',
      description: 'Another city AI circle',
      member_count: 9000,
    }),
    makeCircle({
      id: 'c-mature',
      name: 'AI After Dark',
      slug: 'ai-after-dark',
      category: 'Events',
      description: 'Adults only AI circle',
      member_count: 8000,
      is_mature: true,
    }),
  ];

  test('renders clean My Circles header, empty state, ranked suggestions and top-right search', async () => {
    let createCalls = 0;
    const signals = [
      makeSignal({
        signal_type: 'search',
        category: 'Events',
        keyword: 'robotics',
      }),
    ];
    await renderComponent(CirclesDiscoveryScreen, {
      activeCity: 'hyderabad',
      currentUserId: 'u1',
      circles,
      circleMembers: [],
      discussions: [],
      signals,
      nowMs: NOW,
      isLocalPreview: true,
      onOpenCircle() {},
      onCreateCircle: () => {
        createCalls += 1;
      },
    });

    const header = find('[data-testid="circles-discovery-header"]');
    expect(header?.textContent).toContain('My Circles');
    const headerButtons = all('[data-testid="circles-discovery-header"] button');
    expect(headerButtons).toHaveLength(2);
    expect(headerButtons[headerButtons.length - 1]?.getAttribute('data-testid')).toBe(
      'circles-search-btn'
    );
    expect(find('[data-testid="circles-search-btn"] svg')).not.toBeNull();

    await act(async () => {
      find('[data-testid="circles-create-btn"]')?.click();
    });
    expect(createCalls).toBe(1);

    expect(find('[data-testid="my-circles-empty"]')?.textContent).toBe(
      "You haven't joined any circles yet — explore local picks below."
    );

    const suggestedRows = all('[data-result-kind="suggested-circle"]');
    expect(suggestedRows.map((row) => row.getAttribute('data-testid'))).toEqual([
      'suggested-circle-hyderabad-ai-builders',
      'suggested-circle-biryani-hunters',
    ]);
    expect(
      find('[data-testid="suggested-circle-bengaluru-ai-builders"]')
    ).toBeNull();
    expect(find('[data-testid="suggested-circle-ai-after-dark"]')).toBeNull();

    const aiRow = find('[data-testid="suggested-circle-hyderabad-ai-builders"]');
    expect(aiRow?.textContent).toContain('42 members');
    expect(aiRow?.textContent).toContain('Matches your interests');
    expect(aiRow?.className).toContain('border-0');
    expect(aiRow?.className).toContain('bg-transparent');
    expect(
      Array.from(aiRow?.querySelectorAll('.truncate') ?? []).map(
        (node) => node.textContent
      )
    ).toContain('Weekly AI and robotics meetups');
    expect(
      find('[data-testid="circle-join-btn-hyderabad-ai-builders"]')?.textContent
    ).toBe('Join');

    const bigRow = find('[data-testid="suggested-circle-biryani-hunters"]');
    expect(bigRow?.textContent).toContain('1.2K members');
    expect(bigRow?.textContent).toContain('Popular in Hyderabad');

    await act(async () => {
      find('[data-testid="circles-search-btn"]')?.click();
    });
    const overlay = find('[data-testid="circles-search-overlay"]');
    expect(overlay).not.toBeNull();
    const input = find(
      '[data-testid="circles-search-input"]'
    ) as HTMLInputElement;
    expect(input.getAttribute('placeholder')).toBe('Search circles');
    expect(document.body.textContent).not.toMatch(/Type @|Find Communities|# Communities/);

    await changeInput(input, 'robotics');
    expect(find('[data-testid="circles-search-results"]')).toBeNull();
    expect(find('[data-testid="circles-search-skeleton"]')).not.toBeNull();
    await waitForDebouncedSearch();
    expect(
      all('[data-result-kind="circle-search-result"]').map((row) =>
        row.getAttribute('data-testid')
      )
    ).toEqual(['circles-search-result-hyderabad-ai-builders']);

    await act(async () => {
      find('[data-testid="circles-search-clear"]')?.click();
    });
    expect(input.value).toBe('');
    expect(find('[data-testid="circles-search-hint"]')).not.toBeNull();
    expect(find('[data-testid="circles-search-results"]')).toBeNull();

    await changeInput(input, 'biryani');
    await waitForDebouncedSearch();
    expect(
      all('[data-result-kind="circle-search-result"]').map((row) =>
        row.getAttribute('data-testid')
      )
    ).toEqual(['circles-search-result-biryani-hunters']);

    await act(async () => {
      happyWindow.dispatchEvent(
        new happyWindow.KeyboardEvent('keydown', { key: 'Escape' })
      );
    });
    expect(find('[data-testid="circles-search-overlay"]')).toBeNull();
  });

  test('coalesces rapid typing with a 220ms debounce before running search', async () => {
    expect(CIRCLES_DISCOVERY_DEBOUNCE_MS).toBe(220);
    const calls: string[] = [];
    const search: CircleSearchRunner = async (query, options) => {
      calls.push(query);
      return searchCirclesInSnapshot(circles, query, options);
    };
    await renderComponent(CirclesDiscoveryScreen, {
      activeCity: 'hyderabad',
      currentUserId: 'u1',
      circles,
      circleMembers: [],
      discussions: [],
      nowMs: NOW,
      isLocalPreview: true,
      search,
      onOpenCircle() {},
    });

    await act(async () => {
      find('[data-testid="circles-search-btn"]')?.click();
    });
    const input = find(
      '[data-testid="circles-search-input"]'
    ) as HTMLInputElement;
    await changeInput(input, 'a');
    await waitForDebouncedSearch(100);
    await changeInput(input, 'ai');
    await waitForDebouncedSearch(100);
    expect(calls).toEqual([]);
    await waitForDebouncedSearch(160);
    expect(calls).toEqual(['ai']);
  });

  test('system Back closes the search overlay through app history', async () => {
    function BackHarness() {
      const { controller } = useAppHistoryController();
      return h(AppHistoryProvider, {
        controller,
        children: h(CirclesDiscoveryScreen, {
          activeCity: 'hyderabad',
          currentUserId: 'u1',
          circles,
          circleMembers: [],
          discussions: [],
          nowMs: NOW,
          isLocalPreview: true,
          onOpenCircle() {},
        }),
      });
    }

    await renderElement(h(BackHarness));
    await act(async () => {
      find('[data-testid="circles-search-btn"]')?.click();
    });
    await act(async () => {
      await wait(10);
    });
    expect(find('[data-testid="circles-search-overlay"]')).not.toBeNull();

    await act(async () => {
      happyWindow.dispatchEvent(
        new happyWindow.PopStateEvent('popstate', {
          state: { __hydIndex: 0 },
        })
      );
    });
    expect(find('[data-testid="circles-search-overlay"]')).toBeNull();
  });

  test('renders joined circles ordered by pin/activity and opens with a view signal', async () => {
    const joinedCircles = [
      makeCircle({
        id: 'c-pinned',
        slug: 'pinned',
        name: 'Pinned Circle',
        created_at: new Date(NOW - 90 * DAY_MS).toISOString(),
        updated_at: new Date(NOW - 90 * DAY_MS).toISOString(),
      }),
      makeCircle({
        id: 'c-active',
        slug: 'active',
        name: 'Active Circle',
        created_at: new Date(NOW - 60 * DAY_MS).toISOString(),
        updated_at: new Date(NOW - 60 * DAY_MS).toISOString(),
      }),
      makeCircle({
        id: 'c-recent-join',
        slug: 'recent-join',
        name: 'Recent Join Circle',
        created_at: new Date(NOW - 60 * DAY_MS).toISOString(),
        updated_at: new Date(NOW - 60 * DAY_MS).toISOString(),
      }),
    ];
    const members = [
      makeMember('c-pinned', 'u1', new Date(NOW - 20 * DAY_MS).toISOString()),
      makeMember('c-active', 'u1', new Date(NOW - 5 * DAY_MS).toISOString()),
      makeMember(
        'c-recent-join',
        'u1',
        new Date(NOW - 1 * DAY_MS).toISOString()
      ),
    ];
    const discussions = [
      {
        id: 'd-1',
        circle_id: 'c-active',
        parent_id: null,
        user_id: 'u2',
        content: 'Fresh activity',
        gif_url: null,
        created_at: new Date(NOW - 60 * 60 * 1000).toISOString(),
      },
    ];
    const opened: string[] = [];
    await renderComponent(CirclesDiscoveryScreen, {
      activeCity: 'hyderabad',
      currentUserId: 'u1',
      circles: joinedCircles,
      circleMembers: members,
      discussions,
      pinnedCircleIds: ['c-pinned'],
      nowMs: NOW,
      isLocalPreview: true,
      onOpenCircle: (circle) => opened.push(circle.id),
    });

    expect(find('[data-testid="my-circles-empty"]')).toBeNull();
    expect(
      all('[data-result-kind="joined-circle"]').map((row) =>
        row.getAttribute('data-testid')
      )
    ).toEqual([
      'joined-circle-pinned',
      'joined-circle-active',
      'joined-circle-recent-join',
    ]);

    await act(async () => {
      find('[data-testid="joined-circle-active"]')?.click();
    });
    expect(opened).toEqual(['c-active']);
    const stored = readLocalInterestSignals(undefined, {
      userId: 'u1',
      citySlug: 'hyderabad',
    });
    expect(stored[0]).toMatchObject({
      signal_type: 'view',
      circle_id: 'c-active',
      category: 'Events',
    });
  });

  test('shows optimistic Joined pill and moves circle after successful join', async () => {
    const calls: ToggleCircleMembershipInput[] = [];
    let resolveMembership: ((result: ToggleCircleMembershipResult) => void) | null =
      null;
    const toggleMembership: CircleMembershipRunner = (input) => {
      calls.push(input);
      return new Promise<ToggleCircleMembershipResult>((resolve) => {
        resolveMembership = resolve;
      });
    };
    const joinedEvents: Array<{ circleId: string; userId: string }> = [];
    const notices: Array<{ message: string; tone?: string }> = [];
    await renderComponent(CirclesDiscoveryScreen, {
      activeCity: 'hyderabad',
      currentUserId: 'u1',
      circles,
      circleMembers: [],
      discussions: [],
      nowMs: NOW,
      isLocalPreview: true,
      toggleMembership,
      onOpenCircle() {},
      onJoinedCircle: (circle, member) =>
        joinedEvents.push({ circleId: circle.id, userId: member.user_id }),
      onNotify: (message, tone) => notices.push({ message, tone }),
    });

    const joinButton = find(
      '[data-testid="circle-join-btn-hyderabad-ai-builders"]'
    ) as HTMLButtonElement | null;
    expect(joinButton?.textContent).toBe('Join');
    await act(async () => {
      joinButton?.click();
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      circleId: 'c-ai',
      userId: 'u1',
      join: true,
      isLocalPreview: true,
    });
    expect(
      (
        find(
          '[data-testid="circle-join-btn-hyderabad-ai-builders"]'
        ) as HTMLButtonElement | null
      )?.textContent
    ).toBe('Joined');
    expect(
      (
        find(
          '[data-testid="circle-join-btn-hyderabad-ai-builders"]'
        ) as HTMLButtonElement | null
      )?.disabled
    ).toBe(true);
    expect(
      find('[data-testid="suggested-circle-hyderabad-ai-builders"]')
    ).not.toBeNull();

    await act(async () => {
      resolveMembership?.({
        joined: true,
        member: makeMember('c-ai', 'u1', NOW_ISO),
      });
      await wait(0);
    });
    expect(
      find('[data-testid="suggested-circle-hyderabad-ai-builders"]')
    ).toBeNull();
    const joinedRow = find('[data-testid="joined-circle-hyderabad-ai-builders"]');
    expect(joinedRow).not.toBeNull();
    expect(joinedRow?.textContent).toContain('Hyderabad AI Builders');
    expect(joinedRow?.textContent).toContain('43 members');
    expect(joinedEvents).toEqual([{ circleId: 'c-ai', userId: 'u1' }]);
    expect(notices).toEqual([]);
  });

  test('rolls back an optimistic join pill when membership fails', async () => {
    let rejectMembership: ((error: Error) => void) | null = null;
    const toggleMembership: CircleMembershipRunner = () =>
      new Promise<ToggleCircleMembershipResult>((_resolve, reject) => {
        rejectMembership = reject;
      });
    const notices: Array<{ message: string; tone?: string }> = [];
    await renderComponent(CirclesDiscoveryScreen, {
      activeCity: 'hyderabad',
      currentUserId: 'u1',
      circles,
      circleMembers: [],
      discussions: [],
      nowMs: NOW,
      isLocalPreview: true,
      toggleMembership,
      onOpenCircle() {},
      onNotify: (message, tone) => notices.push({ message, tone }),
    });

    await act(async () => {
      find('[data-testid="circle-join-btn-hyderabad-ai-builders"]')?.click();
    });
    expect(
      find('[data-testid="circle-join-btn-hyderabad-ai-builders"]')?.textContent
    ).toBe('Joined');

    await act(async () => {
      rejectMembership?.(new Error('Network lost'));
      await wait(0);
    });
    expect(
      find('[data-testid="circle-join-btn-hyderabad-ai-builders"]')?.textContent
    ).toBe('Join');
    expect(
      find('[data-testid="suggested-circle-hyderabad-ai-builders"]')
    ).not.toBeNull();
    expect(find('[data-testid="joined-circle-hyderabad-ai-builders"]')).toBeNull();
    expect(find('[data-testid="circles-discovery-notice"]')?.textContent).toBe(
      'Network lost'
    );
    expect(notices).toEqual([{ message: 'Network lost', tone: 'error' }]);
  });
});

describe('optimistic join/leave hook transitions and rollback', () => {
  function HookProbe({
    options,
  }: {
    options: UseCirclesDiscoveryOptions;
  }) {
    const discovery = useCirclesDiscovery(options);
    return h(
      'div',
      null,
      h(
        'div',
        { 'data-testid': 'joined-ids' },
        discovery.joinedCircles.map((circle) => circle.id).join(',')
      ),
      h(
        'div',
        { 'data-testid': 'suggested-ids' },
        discovery.suggestedCircles
          .map((circle) => `${circle.id}:${circle.isJoined ? 'joined' : 'open'}`)
          .join(',')
      ),
      h(
        'div',
        { 'data-testid': 'pending-ids' },
        discovery.pendingCircleIds.join(',')
      ),
      h(
        'div',
        { 'data-testid': 'mutation-error' },
        discovery.mutationError ?? ''
      ),
      ...discovery.circles.map((circle) =>
        h(
          'button',
          {
            key: circle.id,
            type: 'button',
            'data-testid': `toggle-${circle.id}`,
            onClick: () => {
              void discovery.toggleMembership(circle);
            },
          },
          `toggle-${circle.id}`
        )
      )
    );
  }

  test('optimistically leaves a joined circle and rolls back on failure', async () => {
    let rejectLeave: ((error: Error) => void) | null = null;
    const notices: Array<{ message: string; tone?: string }> = [];
    const leftEvents: Array<{ circleId: string; userId: string }> = [];
    const toggleMembership: CircleMembershipRunner = (input) =>
      new Promise<ToggleCircleMembershipResult>((_resolve, reject) => {
        expect(input.join).toBe(false);
        rejectLeave = reject;
      });
    const circles = [
      makeCircle({ id: 'c-joined', member_count: 12 }),
      makeCircle({ id: 'c-open', member_count: 5 }),
    ];
    const baseOptions: UseCirclesDiscoveryOptions = {
      activeCity: 'hyderabad',
      currentUserId: 'u1',
      circles,
      circleMembers: [makeMember('c-joined')],
      discussions: [],
      nowMs: NOW,
      isLocalPreview: true,
      toggleMembership,
      onLeftCircle: (circleId, userId) =>
        leftEvents.push({ circleId, userId }),
      onNotify: (message, tone) => notices.push({ message, tone }),
    };

    await renderComponent(HookProbe, { options: baseOptions });
    expect(find('[data-testid="joined-ids"]')?.textContent).toBe('c-joined');
    expect(find('[data-testid="suggested-ids"]')?.textContent).toBe(
      'c-open:open'
    );

    await act(async () => {
      find('[data-testid="toggle-c-joined"]')?.click();
    });
    expect(find('[data-testid="joined-ids"]')?.textContent).toBe('');
    expect(find('[data-testid="suggested-ids"]')?.textContent).toContain(
      'c-joined:open'
    );
    expect(find('[data-testid="pending-ids"]')?.textContent).toBe('c-joined');

    await act(async () => {
      rejectLeave?.(new Error('Leave failed'));
      await wait(0);
    });
    expect(find('[data-testid="joined-ids"]')?.textContent).toBe('c-joined');
    expect(find('[data-testid="suggested-ids"]')?.textContent).toBe(
      'c-open:open'
    );
    expect(find('[data-testid="pending-ids"]')?.textContent).toBe('');
    expect(find('[data-testid="mutation-error"]')?.textContent).toBe(
      'Leave failed'
    );
    expect(leftEvents).toEqual([]);
    expect(notices).toEqual([{ message: 'Leave failed', tone: 'error' }]);
  });

  test('optimistically joins, then allows leaving successfully', async () => {
    const calls: ToggleCircleMembershipInput[] = [];
    const leftEvents: Array<{ circleId: string; userId: string }> = [];
    const toggleMembership: CircleMembershipRunner = async (input) => {
      calls.push(input);
      if (input.join) {
        return {
          joined: true,
          member: makeMember(input.circleId, input.userId, NOW_ISO),
        };
      }
      return { joined: false };
    };
    const options: UseCirclesDiscoveryOptions = {
      activeCity: 'hyderabad',
      currentUserId: 'u1',
      circles: [makeCircle({ id: 'c-open', member_count: 5 })],
      circleMembers: [],
      discussions: [],
      nowMs: NOW,
      isLocalPreview: true,
      toggleMembership,
      onLeftCircle: (circleId, userId) =>
        leftEvents.push({ circleId, userId }),
    };

    await renderComponent(HookProbe, { options });
    expect(find('[data-testid="joined-ids"]')?.textContent).toBe('');
    expect(find('[data-testid="suggested-ids"]')?.textContent).toBe(
      'c-open:open'
    );

    await act(async () => {
      find('[data-testid="toggle-c-open"]')?.click();
      await wait(0);
    });
    expect(calls[0]?.join).toBe(true);
    expect(find('[data-testid="joined-ids"]')?.textContent).toBe('c-open');
    expect(find('[data-testid="suggested-ids"]')?.textContent).toBe('');

    await act(async () => {
      find('[data-testid="toggle-c-open"]')?.click();
      await wait(0);
    });
    expect(calls[1]?.join).toBe(false);
    expect(find('[data-testid="joined-ids"]')?.textContent).toBe('');
    expect(find('[data-testid="suggested-ids"]')?.textContent).toBe(
      'c-open:open'
    );
    expect(leftEvents).toEqual([{ circleId: 'c-open', userId: 'u1' }]);
  });
});

describe('multi-category Section 8 circle scoring', () => {
  test('matches interest signals against secondary categories in circle.categories[]', () => {
    const multiCategory = makeCircle({
      id: 'c-multi',
      name: 'Late Tech Talks',
      category: 'Technology & AI' as DiscoveryCircle['category'],
      categories: ['Technology & AI', 'Startups & Founders', 'Food & Chai'],
      description: 'Weekly talks',
      member_count: 50,
    });
    const unrelated = makeCircle({
      id: 'c-other',
      name: 'Morning Run Club',
      category: 'Sports' as DiscoveryCircle['category'],
      categories: ['Sports & Cricket'],
      description: 'Running group',
      member_count: 500,
    });

    const ranked = rankSuggestedCircles([unrelated, multiCategory], {
      activeCity: 'hyderabad',
      nowMs: NOW,
      signals: [
        makeSignal({
          signal_type: 'like',
          category: 'Startups & Founders',
        }),
      ],
    });
    expect(ranked[0]?.id).toBe('c-multi');
    expect(ranked[0]?.matchedCategories).toEqual(['Startups & Founders']);
  });
});
