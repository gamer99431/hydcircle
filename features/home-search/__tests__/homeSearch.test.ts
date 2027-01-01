// @ts-expect-error bun:test is provided by the Bun test runner at runtime.
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import {
  act,
  useState,
  createElement as h,
  type ChangeEvent,
  type ComponentType,
  type ReactElement,
} from 'react';
import { createRoot } from 'react-dom/client';
import {
  AppHistoryProvider,
  useAppHistoryController,
} from '@/lib/use-app-history';
import {
  HOME_SEARCH_DEBOUNCE_MS,
  HomeSearchOverlay,
  MAX_RECENT_SEARCHES,
  RECENT_SEARCHES_KEY,
  SearchUserRow,
  addRecentSearch,
  buildIlikePattern,
  clearRecentSearches,
  escapeIlikeTerm,
  formatMemberCount,
  isMatureCircle,
  mapProfileToSearchUser,
  normalizeRecentSearches,
  readRecentSearches,
  removeRecentSearch,
  sanitizeSearchQuery,
  searchHome,
  searchHomeInSnapshot,
  useHomeSearch,
  writeRecentSearches,
} from '../index';
import type {
  HomeSearchResults,
  HomeSearchRunner,
  SearchCircleResult,
  SearchUserResult,
  SearchableCircle,
  SearchableProfile,
} from '../types';

const profile = (raw: Record<string, unknown>): SearchableProfile =>
  raw as unknown as SearchableProfile;

const circle = (raw: Record<string, unknown>): SearchableCircle =>
  raw as unknown as SearchableCircle;

function makeSearchUser(username: string): SearchUserResult {
  return {
    id: `id-${username}`,
    username,
    displayName: username,
    avatarUrl: null,
    avatarIcon: 'A',
    followerCount: 0,
    isBlackTickVerified: false,
  };
}

function makeSearchCircle(slug: string): SearchCircleResult {
  return {
    id: `circle-${slug}`,
    name: slug,
    slug,
    description: '',
    citySlug: 'hyderabad',
    memberCount: 1,
    visibility: 'public',
    isJoined: false,
    isMature: false,
    avatarUrl: null,
    monogram: slug.slice(0, 1).toUpperCase(),
  };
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
    await new Promise((resolve) => happyWindow.setTimeout(resolve, ms));
  });
}

describe('query sanitization and formatting', () => {
  test('trims, strips @/# prefixes, collapses whitespace, removes control chars and caps length', () => {
    expect(sanitizeSearchQuery('  @Ananya   AI  ')).toBe('Ananya AI');
    expect(sanitizeSearchQuery('#biryani-hunt')).toBe('biryani-hunt');
    expect(sanitizeSearchQuery('\u0000  hello\u0007\nworld  ')).toBe(
      'hello world'
    );
    expect(sanitizeSearchQuery('   ')).toBe('');
    expect(sanitizeSearchQuery(null)).toBe('');
    expect(sanitizeSearchQuery('x'.repeat(120))).toHaveLength(80);
  });

  test('escapes ILIKE wildcards and builds parameterized patterns', () => {
    expect(escapeIlikeTerm('50%_off')).toBe('50\\%\\_off');
    expect(escapeIlikeTerm('a\\b')).toBe('a\\\\b');
    expect(buildIlikePattern('  @100%_chai ')).toBe('%100\\%\\_chai%');
  });

  test('formats compact member counts', () => {
    expect(formatMemberCount(1200)).toBe('1.2K members');
    expect(formatMemberCount(1000)).toBe('1K members');
    expect(formatMemberCount(999)).toBe('999 members');
    expect(formatMemberCount(1)).toBe('1 member');
    expect(formatMemberCount(1_200_000)).toBe('1.2M members');
    expect(formatMemberCount(0)).toBe('0 members');
  });
});

describe('snapshot search ordering and ranking', () => {
  test('matches users and active-city circles case-insensitively and returns both groups', () => {
    const profiles = [
      profile({
        id: 'u-1',
        username: 'ananya_ai',
        full_name: 'Ananya Rao',
        role: 'founder',
        interests: ['unwanted-tag'],
      }),
      profile({ id: 'u-2', username: 'karthik_dev', full_name: 'Karthik Rao' }),
      profile({ id: 'u-blocked', username: 'ananya_blocked' }),
      profile({ id: 'me', username: 'ananya_me' }),
    ];
    const circles = [
      circle({
        id: 'c-hyd',
        city_slug: 'hyderabad',
        name: 'Ananya Builders',
        slug: 'ananya-builders',
        description: 'A circle for builders',
        member_count: 1200,
        visibility: 'public',
      }),
      circle({
        id: 'c-blr',
        city_slug: 'bengaluru',
        name: 'Ananya Bengaluru',
        slug: 'ananya-bengaluru',
        description: 'Other city',
        member_count: 50,
        visibility: 'public',
      }),
      circle({
        id: 'c-desc',
        city_slug: 'hyderabad',
        name: 'Weekend Riders',
        slug: 'weekend-riders',
        description: 'Rides with Ananya every Sunday',
        member_count: 20,
        visibility: 'public',
      }),
    ];

    const results = searchHomeInSnapshot('ANANYA', {
      profiles,
      circles,
      currentUserId: 'me',
      activeCity: 'hyderabad',
      blockedIds: new Set(['u-blocked']),
    });

    expect(results.users.map((user) => user.username)).toEqual(['ananya_ai']);
    expect(results.circles.map((item) => item.id)).toEqual([
      'c-hyd',
      'c-desc',
    ]);
    expect(results.circles[0]?.memberCount).toBe(1200);

    const byDisplayName = searchHomeInSnapshot('karthik', {
      profiles,
      circles,
      activeCity: 'hyderabad',
    });
    expect(byDisplayName.users.map((user) => user.id)).toEqual(['u-2']);
  });

  test('ranks exact and prefix matches above substring matches regardless of username sort', () => {
    const profiles = [
      profile({
        id: 'substring',
        username: 'aaa_ananya',
        display_name: 'Rohan',
      }),
      profile({
        id: 'prefix-username',
        username: 'ananya_ai',
        display_name: 'Ananya AI',
      }),
      profile({
        id: 'prefix-display',
        username: 'zzz_builder',
        display_name: 'Ananya Builder',
      }),
      profile({
        id: 'exact',
        username: 'ananya',
        display_name: 'Ananya',
      }),
    ];

    const results = searchHomeInSnapshot('ananya', { profiles, circles: [] });
    expect(results.users.map((user) => user.id)).toEqual([
      'exact',
      'prefix-username',
      'prefix-display',
      'substring',
    ]);
  });
});

describe('mature circle filtering', () => {
  test('hides mature/18+ circles by default and reveals them only when enabled', () => {
    const circles = [
      circle({
        id: 'mature-flag',
        city_slug: 'hyderabad',
        name: 'Midnight Club',
        slug: 'midnight-club',
        description: 'after dark',
        member_count: 10,
        visibility: 'public',
        is_mature: true,
      }),
      circle({
        id: 'mature-alt',
        city_slug: 'hyderabad',
        name: 'Midnight Riders',
        slug: 'midnight-riders',
        description: 'after dark rides',
        member_count: 10,
        visibility: 'public',
        is_18_plus: true,
      }),
      circle({
        id: 'safe',
        city_slug: 'hyderabad',
        name: 'Midnight Chai',
        slug: 'midnight-chai',
        description: 'after dark chai',
        member_count: 30,
        visibility: 'public',
      }),
      circle({
        id: 'other-city',
        city_slug: 'bengaluru',
        name: 'Midnight Bengaluru',
        slug: 'midnight-bengaluru',
        description: 'after dark',
        member_count: 10,
        visibility: 'public',
      }),
    ];

    const hidden = searchHomeInSnapshot('midnight', {
      circles,
      activeCity: 'hyderabad',
    });
    expect(hidden.circles.map((item) => item.id)).toEqual(['safe']);

    const explicitEnabled = searchHomeInSnapshot('midnight', {
      circles,
      activeCity: 'hyderabad',
      showMatureContent: true,
    });
    expect(explicitEnabled.circles.map((item) => item.id).sort()).toEqual([
      'mature-alt',
      'mature-flag',
      'safe',
    ]);

    const viewerEnabled = searchHomeInSnapshot('midnight', {
      circles,
      activeCity: 'hyderabad',
      viewer: { show_mature_content: true },
    });
    expect(viewerEnabled.circles).toHaveLength(3);
    expect(isMatureCircle({ is_mature: false, is_18_plus: true })).toBe(true);
  });
});

describe('user rows and Clouded Black Tick rules', () => {
  test('maps only display identity and shows the tick only at 10K+ or verified with zero roles/interests', async () => {
    const mapped = mapProfileToSearchUser(
      profile({
        id: 'u-1',
        username: 'ananya_ai',
        full_name: 'Ananya Rao',
        avatar_url: null,
        avatar_icon: 'A',
        role: 'founder',
        interests: ['crypto', 'unwanted-tag'],
        blue_tick: true,
        is_black_tick_verified: false,
        followers_count: 9999,
      })
    );

    expect(mapped).not.toBeNull();
    expect(Object.keys(mapped ?? {}).sort()).toEqual([
      'avatarIcon',
      'avatarUrl',
      'displayName',
      'followerCount',
      'id',
      'isBlackTickVerified',
      'isPrivate',
      'username',
    ]);
    expect(JSON.stringify(mapped)).not.toMatch(
      /founder|admin|member|crypto|unwanted-tag|blue/i
    );

    const base = mapped as SearchUserResult;
    for (const [followerCount, isBlackTickVerified, visible] of [
      [9999, false, false],
      [10000, false, true],
      [12000, false, true],
      [500, true, true],
      [0, false, false],
    ] as const) {
      await renderComponent(SearchUserRow, {
        item: {
          ...base,
          displayName: 'Ananya Rao',
          followerCount,
          isBlackTickVerified,
        },
        onSelect() {},
      });
      expect(!!find('svg[aria-label="Verified"]')).toBe(visible);
      expect(document.body.textContent).toContain('Ananya Rao');
      expect(document.body.textContent).toContain('@ananya_ai');
      expect(document.body.innerHTML).not.toMatch(
        /founder|admin|member|crypto|unwanted-tag|blue/i
      );
      if (visible) {
        expect(document.body.innerHTML).not.toMatch(/blue|#1d9bf0/i);
      }
    }
  });
});

describe('recent searches persistence and controls', () => {
  test('persists to localStorage, dedupes case-insensitively, caps at 8, deletes and clears', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    };

    expect(RECENT_SEARCHES_KEY).toBe('citycircle_recent_searches_v1');
    expect(MAX_RECENT_SEARCHES).toBe(8);

    let list: string[] = [];
    for (let index = 1; index <= 10; index += 1) {
      list = addRecentSearch(list, `query-${index}`);
    }
    expect(list).toHaveLength(8);
    expect(list[0]).toBe('query-10');
    expect(list[7]).toBe('query-3');

    list = addRecentSearch(list, 'QUERY-10');
    expect(list).toHaveLength(8);
    expect(list[0]).toBe('QUERY-10');
    expect(list.filter((term) => term.toLowerCase() === 'query-10')).toHaveLength(1);

    writeRecentSearches(list, storage);
    expect(JSON.parse(store.get(RECENT_SEARCHES_KEY) ?? '[]')).toEqual(list);
    expect(readRecentSearches(storage)).toEqual(list);

    list = removeRecentSearch(list, 'query-10');
    expect(list.some((term) => term.toLowerCase() === 'query-10')).toBe(false);
    writeRecentSearches(list, storage);
    expect(readRecentSearches(storage)).toEqual(list);

    expect(normalizeRecentSearches(['  Chai ', 'chai', '', 42, 'x'.repeat(100)])).toEqual([
      'Chai',
      'x'.repeat(80),
    ]);

    clearRecentSearches(storage);
    expect(store.has(RECENT_SEARCHES_KEY)).toBe(false);
    expect(readRecentSearches(storage)).toEqual([]);
  });

  test('shows recents when focused and empty, supports individual delete and Clear all', async () => {
    happyWindow.localStorage.setItem(
      RECENT_SEARCHES_KEY,
      JSON.stringify(['chai', 'ananya', 'riders'])
    );
    let closeCalls = 0;
    await renderComponent(HomeSearchOverlay, {
      open: true,
      isLocalPreview: true,
      profiles: [],
      circles: [],
      search: async () => ({ users: [], circles: [] }),
      onClose: () => {
        closeCalls += 1;
      },
      onSelectUser() {},
      onSelectCircle() {},
    });

    const recent = find('[data-testid="home-search-recent"]');
    expect(recent).not.toBeNull();
    expect(recent?.textContent).toContain('chai');
    expect(recent?.textContent).toContain('ananya');
    expect(recent?.textContent).toContain('riders');

    const removeAnanya = find(
      '[data-testid="home-search-recent-remove-ananya"]'
    );
    await act(async () => {
      removeAnanya?.click();
    });
    expect(
      JSON.parse(happyWindow.localStorage.getItem(RECENT_SEARCHES_KEY) ?? '[]')
    ).toEqual(['chai', 'riders']);
    expect(
      find('[data-testid="home-search-recent-remove-ananya"]')
    ).toBeNull();

    const chaiButton = all('[data-testid="home-search-recent"] button').find(
      (button) => button.textContent?.trim() === 'chai'
    );
    await act(async () => {
      chaiButton?.click();
    });
    const input = find('[data-testid="home-search-input"]') as HTMLInputElement;
    expect(input.value).toBe('chai');
    expect(find('[data-testid="home-search-recent"]')).toBeNull();

    await act(async () => {
      find('[data-testid="home-search-clear"]')?.click();
    });
    expect(input.value).toBe('');
    expect(find('[data-testid="home-search-recent"]')).not.toBeNull();

    await act(async () => {
      input.blur();
    });
    expect(find('[data-testid="home-search-recent"]')).toBeNull();
    await act(async () => {
      input.focus();
    });
    expect(find('[data-testid="home-search-recent"]')).not.toBeNull();

    await act(async () => {
      find('[data-testid="home-search-recent-clear"]')?.click();
    });
    expect(find('[data-testid="home-search-recent"]')).toBeNull();
    expect(happyWindow.localStorage.getItem(RECENT_SEARCHES_KEY)).toBeNull();
    expect(closeCalls).toBe(0);
  });
});

describe('overlay UI, navigation and lifecycle', () => {
  test('renders frameless Users-before-Circles rows, records query on select, empty state and Escape close', async () => {
    const profiles = [
      profile({
        id: 'u-1',
        username: 'ananya_ai',
        display_name: 'Ananya Rao',
        avatar_url: null,
        avatar_icon: 'A',
        role: 'founder',
        interests: ['crypto'],
        followers_count: 10000,
        is_black_tick_verified: false,
      }),
    ];
    const circles = [
      circle({
        id: 'c-1',
        city_slug: 'hyderabad',
        name: 'Ananya Builders',
        slug: 'ananya-builders',
        description: 'Builders circle',
        member_count: 1200,
        visibility: 'public',
        created_by: 'someone',
      }),
      circle({
        id: 'c-mature',
        city_slug: 'hyderabad',
        name: 'Ananya After Dark',
        slug: 'ananya-after-dark',
        description: 'Mature circle',
        member_count: 10,
        visibility: 'public',
        created_by: 'someone',
        is_mature: true,
      }),
    ];
    const circleMembers = [
      {
        circle_id: 'c-1',
        user_id: 'me',
        role: 'member' as const,
        joined_at: '2026-12-26T00:00:00.000Z',
      },
    ];
    const selectedUsers: SearchUserResult[] = [];
    const selectedCircles: SearchCircleResult[] = [];
    let closeCalls = 0;

    await renderComponent(HomeSearchOverlay, {
      open: true,
      activeCity: 'hyderabad',
      currentUserId: 'me',
      isLocalPreview: true,
      profiles,
      circles,
      circleMembers,
      initialQuery: 'ananya',
      onClose: () => {
        closeCalls += 1;
      },
      onSelectUser: (user) => selectedUsers.push(user),
      onSelectCircle: (item) => selectedCircles.push(item),
    });
    await waitForDebouncedSearch();

    const overlay = find('[data-testid="home-search-overlay"]');
    expect(overlay).not.toBeNull();
    const input = find('[data-testid="home-search-input"]') as HTMLInputElement;
    expect(input.getAttribute('placeholder')).toBe('Search CityCircle');
    expect(find('[data-testid="home-search-clear"]')).not.toBeNull();
    expect(overlay?.style.getPropertyValue('--text')).toBe('#ffffff');
    expect(overlay?.style.getPropertyValue('--text-muted')).toBe('#a1a1aa');

    // Strict Users-before-Circles ordering.
    const sections = all(
      '[data-testid="home-search-users-section"], [data-testid="home-search-circles-section"]'
    ).map((section) => section.getAttribute('data-testid'));
    expect(sections).toEqual([
      'home-search-users-section',
      'home-search-circles-section',
    ]);
    const resultRows = all('[data-result-kind]');
    expect(resultRows.map((row) => row.getAttribute('data-result-kind'))).toEqual([
      'user',
      'circle',
    ]);

    // User row: display name + tick + handle, no roles/interests/blue tick.
    const userRow = find('[data-testid="home-search-user-ananya_ai"]');
    expect(userRow?.textContent).toContain('Ananya Rao');
    expect(userRow?.textContent).toContain('@ananya_ai');
    expect(userRow?.querySelector('svg[aria-label="Verified"]')).not.toBeNull();
    expect(document.body.textContent).not.toMatch(
      /founder|admin|unwanted-tag|crypto|blue tick/i
    );

    // Circle row: compact member count, join state, frameless styling; mature hidden by default.
    const circleRow = find('[data-testid="home-search-circle-ananya-builders"]');
    expect(circleRow?.textContent).toContain('Ananya Builders');
    expect(circleRow?.textContent).toContain('1.2K members');
    expect(circleRow?.textContent).toContain('Joined');
    expect(circleRow?.className).toContain('border-0');
    expect(circleRow?.className).toContain('bg-transparent');
    expect(circleRow?.className).not.toMatch(/rounded-|border-b|border-t|bg-zinc/);
    expect(
      find('[data-testid="home-search-circle-ananya-after-dark"]')
    ).toBeNull();

    // No legacy @/# helper cards, chips or prompts.
    expect(document.body.textContent).not.toContain('#');
    expect(document.body.textContent).not.toMatch(/Type @|Find People|Find Communities|# Communities/);
    expect(find('[data-testid^="search-chip"]')).toBeNull();

    // Selecting a user records the query and navigates.
    await act(async () => {
      userRow?.click();
    });
    expect(selectedUsers.map((user) => user.id)).toEqual(['u-1']);
    expect(closeCalls).toBe(1);
    expect(
      JSON.parse(happyWindow.localStorage.getItem(RECENT_SEARCHES_KEY) ?? '[]')
    ).toEqual(['ananya']);

    // Selecting a circle also navigates and dedupes the same query.
    await act(async () => {
      circleRow?.click();
    });
    expect(selectedCircles.map((item) => item.id)).toEqual(['c-1']);
    expect(closeCalls).toBe(2);
    expect(
      JSON.parse(happyWindow.localStorage.getItem(RECENT_SEARCHES_KEY) ?? '[]')
    ).toEqual(['ananya']);

    // Inline clear returns to recent searches, then typing a missing term shows empty state.
    await act(async () => {
      find('[data-testid="home-search-clear"]')?.click();
    });
    expect(input.value).toBe('');
    expect(find('[data-testid="home-search-recent"]')).not.toBeNull();

    await changeInput(input, 'no-such-result');
    await waitForDebouncedSearch();
    expect(find('[data-testid="home-search-empty"]')?.textContent).toBe(
      'No users or circles found for "no-such-result"'
    );

    const closesBeforeEscape = closeCalls;
    await act(async () => {
      happyWindow.dispatchEvent(
        new happyWindow.KeyboardEvent('keydown', { key: 'Escape' })
      );
    });
    expect(closeCalls).toBe(closesBeforeEscape + 1);
  });

  test('system Back closes the overlay through app history', async () => {
    function BackHarness() {
      const { controller } = useAppHistoryController();
      const [open, setOpen] = useState(true);
      return h(AppHistoryProvider, {
        controller,
        children: open
          ? h(HomeSearchOverlay, {
              open: true,
              isLocalPreview: true,
              profiles: [],
              circles: [],
              onClose: () => setOpen(false),
              onSelectUser() {},
              onSelectCircle() {},
            })
          : h('div', { 'data-testid': 'search-closed' }, 'closed'),
      });
    }

    await renderElement(h(BackHarness));
    await act(async () => {
      await new Promise((resolve) => happyWindow.setTimeout(resolve, 10));
    });
    expect(find('[data-testid="home-search-overlay"]')).not.toBeNull();

    await act(async () => {
      happyWindow.dispatchEvent(
        new happyWindow.PopStateEvent('popstate', {
          state: { __hydIndex: 0 },
        })
      );
    });
    expect(find('[data-testid="home-search-overlay"]')).toBeNull();
    expect(find('[data-testid="search-closed"]')).not.toBeNull();
  });
});

describe('debounce and stale-response race guard', () => {
  test('debounces 220ms, aborts previous request and ignores stale responses', async () => {
    expect(HOME_SEARCH_DEBOUNCE_MS).toBe(220);
    const calls: Array<{ query: string; signal?: AbortSignal }> = [];
    const resolvers = new Map<
      string,
      (value: HomeSearchResults) => void
    >();
    const search: HomeSearchRunner = (query, options) => {
      calls.push({ query, signal: options.signal });
      return new Promise<HomeSearchResults>((resolve) => {
        resolvers.set(query, resolve);
      });
    };

    function SearchHarness() {
      const state = useHomeSearch({
        open: true,
        search,
        isLocalPreview: true,
      });
      return h(
        'div',
        null,
        h('input', {
          'data-testid': 'race-input',
          value: state.query,
          onInput: (event: ChangeEvent<HTMLInputElement>) =>
            state.setQuery(event.currentTarget.value),
        }),
        h(
          'span',
          { 'data-testid': 'race-users' },
          state.results.users.map((user) => user.username).join(',')
        ),
        h(
          'span',
          { 'data-testid': 'race-circles' },
          state.results.circles.map((item) => item.slug).join(',')
        ),
        h(
          'span',
          { 'data-testid': 'race-loading' },
          String(state.loading)
        )
      );
    }

    await renderElement(h(SearchHarness));
    const input = find('[data-testid="race-input"]') as HTMLInputElement;

    await changeInput(input, 'alpha');
    expect(calls).toHaveLength(0);
    await waitForDebouncedSearch();
    expect(calls.map((call) => call.query)).toEqual(['alpha']);

    await changeInput(input, 'beta');
    expect(calls[0]?.signal?.aborted).toBe(true);
    await waitForDebouncedSearch();
    expect(calls.map((call) => call.query)).toEqual(['alpha', 'beta']);

    await act(async () => {
      resolvers.get('beta')?.({
        users: [makeSearchUser('beta_user')],
        circles: [makeSearchCircle('beta-circle')],
      });
    });
    expect(find('[data-testid="race-users"]')?.textContent).toBe('beta_user');
    expect(find('[data-testid="race-circles"]')?.textContent).toBe(
      'beta-circle'
    );
    expect(find('[data-testid="race-loading"]')?.textContent).toBe('false');

    // A late response from the earlier query must not overwrite the newer result.
    await act(async () => {
      resolvers.get('alpha')?.({
        users: [makeSearchUser('alpha_user')],
        circles: [makeSearchCircle('alpha-circle')],
      });
    });
    expect(find('[data-testid="race-users"]')?.textContent).toBe('beta_user');
    expect(find('[data-testid="race-circles"]')?.textContent).toBe(
      'beta-circle'
    );
  });
});

describe('live search privacy hardening', () => {
  test('queries only public_profiles with explicit non-PII columns and never probes display_name/full_name', async () => {
    const recorded: Array<{ table: string; columns: string; filters: string[] }> = [];
    const mockClient = {
      from(table: string) {
        const entry = { table, columns: '', filters: [] as string[] };
        recorded.push(entry);
        const builder = {
          select(columns: string) {
            entry.columns = columns;
            return builder;
          },
          ilike(column: string, pattern: string) {
            entry.filters.push(`ilike:${column}:${pattern}`);
            return builder;
          },
          eq(column: string, value: unknown) {
            entry.filters.push(`eq:${column}:${String(value)}`);
            return builder;
          },
          neq(column: string, value: unknown) {
            entry.filters.push(`neq:${column}:${String(value)}`);
            return builder;
          },
          limit() {
            return builder;
          },
          abortSignal() {
            return Promise.resolve({
              data:
                table === 'public_profiles'
                  ? [
                      {
                        id: 'u-pub',
                        username: 'ananya_ai',
                        avatar_url: null,
                        avatar_icon: 'A',
                        is_private: false,
                        is_suspended: false,
                        is_black_tick_verified: true,
                      },
                    ]
                  : [],
              error: null,
            });
          },
        };
        return builder;
      },
    };

    const result = await searchHome('ananya', {
      client: mockClient as unknown as Parameters<typeof searchHome>[1] extends { client?: infer C } ? C : never,
      activeCity: 'hyderabad',
      currentUserId: 'staff-1',
      signal: new AbortController().signal,
    });

    expect(result.users.map((u) => u.username)).toEqual(['ananya_ai']);
    const profileQueries = recorded.filter(
      (q) => q.table === 'profiles' || q.table === 'public_profiles'
    );
    expect(profileQueries).toHaveLength(1);
    expect(profileQueries[0]?.table).toBe('public_profiles');
    expect(profileQueries[0]?.columns).not.toBe('*');
    expect(profileQueries[0]?.columns).not.toMatch(/email|phone|dob|full_name|display_name/);
  });
});
