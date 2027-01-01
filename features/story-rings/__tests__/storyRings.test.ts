// @ts-expect-error bun:test is provided by the Bun test runner at runtime.
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Window } from 'happy-dom';
import {
  act,
  createElement as h,
  type ComponentType,
  type ReactElement,
} from 'react';
import { createRoot } from 'react-dom/client';
import {
  CircularStoryStrip,
  RING_GAP_DARK,
  RING_GAP_LIGHT,
  SEEN_RING_DARK,
  SEEN_RING_LIGHT,
  STORY_VIEWS_STORAGE_KEY,
  UNSEEN_RING_GRADIENT,
  clearLocalViewedStoryIds,
  fetchViewedStoryIds,
  groupStoriesByAuthor,
  markAuthorStoriesViewed,
  readLocalViewedStoryIds,
  resetStoryRingsStore,
  upsertStoryViews,
  useStoryRings,
  writeLocalViewedStoryIds,
  type StoryItem,
  type StoryViewsStorageLike,
  type UseStoryRingsResult,
} from '../index';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  const storage: StoryViewsStorageLike = {
    getItem: (key) => (map.has(key) ? (map.get(key) ?? null) : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
  return { storage, map };
}

function createFakeSupabaseClient(options: {
  initialRows?: { story_id: string }[];
  selectError?: { message: string } | null;
  upsertError?: { message: string } | null;
} = {}) {
  const calls: {
    table: string;
    op: 'select' | 'upsert';
    payload?: unknown;
    options?: unknown;
  }[] = [];

  const client = {
    from(table: string) {
      return {
        select() {
          calls.push({ table, op: 'select' });
          const builder = {
            eq() {
              return builder;
            },
            order() {
              return builder;
            },
            limit: async () => ({
              data: options.selectError ? null : (options.initialRows ?? []),
              error: options.selectError ?? null,
            }),
          };
          return builder;
        },
        upsert: async (payload: unknown, upsertOpts?: unknown) => {
          calls.push({ table, op: 'upsert', payload, options: upsertOpts });
          return { data: null, error: options.upsertError ?? null };
        },
      };
    },
  } as unknown as Pick<SupabaseClient, 'from'>;

  return { client, calls };
}

function sampleStory(overrides: Partial<StoryItem> & { id: string; author_id: string; created_at: string }): StoryItem {
  return {
    media_type: 'image',
    media_url: 'https://example.com/story.jpg',
    caption: 'Test story',
    visibility: 'public',
    city_slug: 'hyderabad',
    duration_sec: 6,
    ...overrides,
  };
}

describe('storyRingUtils — grouping, partial views, and deterministic ordering', () => {
  test('keeps gradient unseen ring for unseen stories and flips to muted seen state when all stories are watched', () => {
    const stories: StoryItem[] = [
      sampleStory({ id: 's1', author_id: 'u-alex', created_at: '2027-01-01T10:00:00.000Z' }),
    ];
    const authorsById = {
      'u-alex': { username: 'alex_hyd', avatar_url: null, avatar_icon: '🛵' },
    };

    const before = groupStoriesByAuthor(stories, new Set(), 'u-me', { authorsById });
    expect(before.length).toBe(2);
    expect(before[0].isCurrentUser).toBe(true);
    expect(before[0].displayLabel).toBe('Your story');
    expect(before[0].ringState).toBe('empty');
    expect(before[0].hasActiveStories).toBe(false);

    expect(before[1].authorId).toBe('u-alex');
    expect(before[1].displayLabel).toBe('alex_hyd');
    expect(before[1].hasUnseen).toBe(true);
    expect(before[1].unseenCount).toBe(1);
    expect(before[1].ringState).toBe('unseen');

    const afterSet = markAuthorStoriesViewed(new Set(), ['s1']);
    const after = groupStoriesByAuthor(stories, afterSet, 'u-me', { authorsById });
    expect(after[1].hasUnseen).toBe(false);
    expect(after[1].unseenCount).toBe(0);
    expect(after[1].ringState).toBe('seen');
  });

  test('partial views (1 of 2 seen) keep unseen gradient ring and point firstUnseenIndex to the remaining story', () => {
    const stories: StoryItem[] = [
      sampleStory({ id: 's-old', author_id: 'u-priya', created_at: '2027-01-01T08:00:00.000Z' }),
      sampleStory({ id: 's-new', author_id: 'u-priya', created_at: '2027-01-01T09:00:00.000Z' }),
    ];

    const partialViewed = markAuthorStoriesViewed(new Set(), ['s-old']);
    const partial = groupStoriesByAuthor(stories, partialViewed, 'u-me');
    const priyaPartial = partial.find((r) => r.authorId === 'u-priya')!;
    expect(priyaPartial.hasUnseen).toBe(true);
    expect(priyaPartial.unseenCount).toBe(1);
    expect(priyaPartial.totalCount).toBe(2);
    expect(priyaPartial.firstUnseenIndex).toBe(1);
    expect(priyaPartial.ringState).toBe('unseen');

    const allViewed = markAuthorStoriesViewed(partialViewed, ['s-new']);
    const complete = groupStoriesByAuthor(stories, allViewed, 'u-me');
    const priyaComplete = complete.find((r) => r.authorId === 'u-priya')!;
    expect(priyaComplete.hasUnseen).toBe(false);
    expect(priyaComplete.unseenCount).toBe(0);
    expect(priyaComplete.firstUnseenIndex).toBe(0);
    expect(priyaComplete.ringState).toBe('seen');
  });

  test('markAuthorStoriesViewed is immutable and ignores empty values', () => {
    const initial = new Set(['s1']);
    const updated = markAuthorStoriesViewed(initial, ['s2', '', '   ', 's1']);
    expect(Array.from(initial)).toEqual(['s1']);
    expect(Array.from(updated).sort()).toEqual(['s1', 's2']);
  });

  test('orders Your story first, then unseen newest-first, then seen newest-first and shifts newly seen user behind unseen', () => {
    const stories: StoryItem[] = [
      sampleStory({ id: 'me-1', author_id: 'u-me', created_at: '2027-01-01T06:00:00.000Z' }),
      sampleStory({ id: 'a-1', author_id: 'u-newest', created_at: '2027-01-01T11:00:00.000Z' }),
      sampleStory({ id: 'b-1', author_id: 'u-mid', created_at: '2027-01-01T10:00:00.000Z' }),
      sampleStory({ id: 'c-1', author_id: 'u-older', created_at: '2027-01-01T09:00:00.000Z' }),
    ];

    const initial = groupStoriesByAuthor(stories, new Set(), 'u-me');
    expect(initial.map((r) => r.authorId)).toEqual([
      'u-me',
      'u-newest',
      'u-mid',
      'u-older',
    ]);

    const afterWatchingNewest = groupStoriesByAuthor(
      stories,
      new Set(['a-1']),
      'u-me'
    );
    expect(afterWatchingNewest.map((r) => r.authorId)).toEqual([
      'u-me',
      'u-mid',
      'u-older',
      'u-newest',
    ]);
    expect(afterWatchingNewest[1].hasUnseen).toBe(true);
    expect(afterWatchingNewest[2].hasUnseen).toBe(true);
    expect(afterWatchingNewest[3].hasUnseen).toBe(false);

    // Watching mid shifts mid behind older (still unseen) and ahead of u-newest (older seen timestamp).
    const afterWatchingMid = groupStoriesByAuthor(
      stories,
      new Set(['a-1', 'b-1']),
      'u-me'
    );
    expect(afterWatchingMid.map((r) => r.authorId)).toEqual([
      'u-me',
      'u-older',
      'u-newest',
      'u-mid',
    ]);
  });
});

describe('storyViewsService — localStorage fallback & Supabase upsert', () => {
  test('handles corrupt JSON, non-arrays, throwing storage, and deduplicates story IDs cleanly', () => {
    const corrupt = createMemoryStorage({ [STORY_VIEWS_STORAGE_KEY]: '{broken-json' });
    expect(readLocalViewedStoryIds(corrupt.storage)).toEqual([]);

    const primitive = createMemoryStorage({ [STORY_VIEWS_STORAGE_KEY]: '"hello"' });
    expect(readLocalViewedStoryIds(primitive.storage)).toEqual([]);

    const wrapped = createMemoryStorage({
      [STORY_VIEWS_STORAGE_KEY]: JSON.stringify({ ids: ['s1', 's2', 's1', '  '] }),
    });
    expect(readLocalViewedStoryIds(wrapped.storage)).toEqual(['s1', 's2']);

    const mem = createMemoryStorage();
    expect(writeLocalViewedStoryIds(['s1', 's2', 's1', '  s3  ', ''], mem.storage)).toBe(true);
    expect(JSON.parse(mem.map.get(STORY_VIEWS_STORAGE_KEY) || '[]')).toEqual([
      's1',
      's2',
      's3',
    ]);
    expect(clearLocalViewedStoryIds(mem.storage)).toBe(true);
    expect(readLocalViewedStoryIds(mem.storage)).toEqual([]);

    const throwing: StoryViewsStorageLike = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    expect(readLocalViewedStoryIds(throwing)).toEqual([]);
    expect(writeLocalViewedStoryIds(['s1'], throwing)).toBe(false);
    expect(clearLocalViewedStoryIds(throwing)).toBe(false);
  });

  test('fetchViewedStoryIds merges remote story_views with local cache and upsert uses onConflict story_id,viewer_id', async () => {
    const mem = createMemoryStorage({
      [STORY_VIEWS_STORAGE_KEY]: JSON.stringify(['local-1']),
    });
    const fake = createFakeSupabaseClient({
      initialRows: [{ story_id: 'remote-1' }, { story_id: 'local-1' }],
    });

    const merged = await fetchViewedStoryIds({
      viewerId: 'viewer-1',
      supabaseClient: fake.client,
      storage: mem.storage,
    });
    expect(Array.from(merged).sort()).toEqual(['local-1', 'remote-1']);
    expect(readLocalViewedStoryIds(mem.storage).sort()).toEqual([
      'local-1',
      'remote-1',
    ]);

    const res = await upsertStoryViews({
      viewerId: 'viewer-1',
      storyIds: ['s-9', 's-9', 's-10'],
      viewedAt: '2027-01-01T12:00:00.000Z',
      supabaseClient: fake.client,
      storage: mem.storage,
    });
    expect(res.synced).toBe(true);
    expect(res.storyIds).toEqual(['s-9', 's-10']);

    const upsertCall = fake.calls.find((c) => c.op === 'upsert');
    expect(upsertCall?.table).toBe('story_views');
    expect(upsertCall?.options).toEqual({ onConflict: 'story_id,viewer_id' });
    expect(upsertCall?.payload).toEqual([
      {
        story_id: 's-9',
        viewer_id: 'viewer-1',
        viewed_at: '2027-01-01T12:00:00.000Z',
      },
      {
        story_id: 's-10',
        viewer_id: 'viewer-1',
        viewed_at: '2027-01-01T12:00:00.000Z',
      },
    ]);
  });
});

describe('CircularStoryStrip & useStoryRings cross-tab sync', () => {
  let happyWindow: Window;
  let container: HTMLDivElement;
  let originalWindow: unknown;
  let originalDocument: unknown;
  let originalNavigator: unknown;
  let originalActFlag: unknown;

  beforeEach(() => {
    resetStoryRingsStore();
    happyWindow = new Window({ url: 'http://localhost:3000' });
    originalWindow = globalThis.window;
    originalDocument = globalThis.document;
    originalNavigator = globalThis.navigator;
    originalActFlag = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
      .IS_REACT_ACT_ENVIRONMENT;

    Object.defineProperty(globalThis, 'window', {
      value: happyWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'document', {
      value: happyWindow.document,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: happyWindow.navigator,
      configurable: true,
      writable: true,
    });
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
      true;

    const el = happyWindow.document.createElement('div');
    happyWindow.document.body.appendChild(el);
    container = el as unknown as HTMLDivElement;
  });

  afterEach(() => {
    resetStoryRingsStore();
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'document', {
      value: originalDocument,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
      writable: true,
    });
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
      originalActFlag as boolean;
    happyWindow.close();
  });

  test('renders pure circular avatars with hidden scrollbar classes, gradient unseen rings, muted gray seen rings, and zero box cards', async () => {
    const stories: StoryItem[] = [
      sampleStory({ id: 's-unseen', author_id: 'u-1', created_at: '2027-01-01T11:00:00.000Z' }),
      sampleStory({ id: 's-seen', author_id: 'u-2', created_at: '2027-01-01T12:00:00.000Z' }),
    ];
    const authorsById = {
      'u-1': { username: 'arjun_hyd', avatar_url: null, avatar_icon: '🛵' },
      'u-2': { username: 'priya_ux', avatar_url: null, avatar_icon: '🎨' },
    };
    const rings = groupStoriesByAuthor(stories, new Set(['s-seen']), 'u-me', {
      authorsById,
    });

    const selected: string[] = [];
    let addCalls = 0;

    const root = createRoot(container);
    await act(async () => {
      root.render(
        h(CircularStoryStrip as unknown as ComponentType<Record<string, unknown>>, {
          rings,
          colorScheme: 'dark',
          ariaLabel: '24h Public Stories',
          onSelectRing: (ring: { authorId: string }) => selected.push(ring.authorId),
          onAddStory: () => {
            addCalls += 1;
          },
        }) as ReactElement
      );
    });

    const strip = container.querySelector('[data-testid="circular-story-strip"]') as HTMLElement;
    expect(strip).not.toBeNull();
    expect(strip.className).toContain('overflow-x-auto');
    expect(strip.className).toContain('[scrollbar-width:none]');
    expect(strip.className).toContain('[-ms-overflow-style:none]');
    expect(strip.className).toContain('[&::-webkit-scrollbar]:hidden');
    // Zero box-card wrappers
    expect(container.innerHTML).not.toContain('rounded-2xl');
    expect(container.innerHTML).not.toContain('h-[124px]');

    // Order: Your story (empty with + badge), unseen u-1, seen u-2
    const items = Array.from(
      strip.querySelectorAll('[role="listitem"]')
    ) as HTMLElement[];
    expect(items.length).toBe(3);
    expect(items[0].getAttribute('data-ring-state')).toBe('empty');
    expect(items[1].getAttribute('data-ring-state')).toBe('unseen');
    expect(items[2].getAttribute('data-ring-state')).toBe('seen');

    expect(
      container.querySelector('[data-testid="story-ring-label-self"]')?.textContent
    ).toBe('Your story');
    expect(
      container.querySelector('[data-testid="story-ring-add-badge"]')
    ).not.toBeNull();

    const unseenBtn = container.querySelector(
      '[data-testid="story-ring-button-u-1"]'
    ) as HTMLButtonElement;
    const seenBtn = container.querySelector(
      '[data-testid="story-ring-button-u-2"]'
    ) as HTMLButtonElement;
    expect(unseenBtn.className).toContain('rounded-full');
    expect(unseenBtn.className).toContain('h-16');
    expect(unseenBtn.className).toContain('w-16');
    expect(unseenBtn.style.background).toBe(UNSEEN_RING_GRADIENT);
    expect(seenBtn.style.background).toBe(SEEN_RING_DARK);
    expect((seenBtn.firstElementChild as HTMLElement).style.backgroundColor).toBe(
      RING_GAP_DARK
    );

    const selfBtn = container.querySelector(
      '[data-testid="story-ring-button-self"]'
    ) as HTMLButtonElement;
    await act(async () => {
      selfBtn.click();
      unseenBtn.click();
    });
    expect(addCalls).toBe(1);
    expect(selected).toEqual(['u-1']);

    // Light mode uses #d4d4d8 seen ring and #ffffff gap.
    await act(async () => {
      root.render(
        h(CircularStoryStrip as unknown as ComponentType<Record<string, unknown>>, {
          rings,
          colorScheme: 'light',
          onSelectRing: () => {},
        }) as ReactElement
      );
    });
    const seenLightBtn = container.querySelector(
      '[data-testid="story-ring-button-u-2"]'
    ) as HTMLButtonElement;
    expect(seenLightBtn.style.background).toBe(SEEN_RING_LIGHT);
    expect((seenLightBtn.firstElementChild as HTMLElement).style.backgroundColor).toBe(
      RING_GAP_LIGHT
    );

    await act(async () => {
      root.unmount();
    });
  });

  test('syncs viewed state instantly across For You and Following tabs and two mounted hook consumers', async () => {
    const sharedStory = sampleStory({
      id: 's-shared',
      author_id: 'u-priya',
      created_at: '2027-01-01T11:30:00.000Z',
    });
    const olderStory = sampleStory({
      id: 's-older',
      author_id: 'u-karthik',
      created_at: '2027-01-01T10:00:00.000Z',
    });
    const mem = createMemoryStorage();
    const fake = createFakeSupabaseClient();

    let tabA: UseStoryRingsResult<StoryItem> | null = null;
    let tabB: UseStoryRingsResult<StoryItem> | null = null;

    function ForYouConsumer() {
      tabA = useStoryRings({
        currentUserId: 'u-me',
        forYouStories: [sharedStory, olderStory],
        followingStories: [sharedStory],
        supabaseClient: fake.client,
        storage: mem.storage,
      });
      return null;
    }

    function FollowingConsumer() {
      tabB = useStoryRings({
        currentUserId: 'u-me',
        forYouStories: [sharedStory, olderStory],
        followingStories: [sharedStory],
        supabaseClient: fake.client,
        storage: mem.storage,
      });
      return null;
    }

    const root = createRoot(container);
    await act(async () => {
      root.render(h('div', null, h(ForYouConsumer), h(FollowingConsumer)));
    });

    expect(tabA!.forYouRings.map((r) => r.authorId)).toEqual([
      'u-me',
      'u-priya',
      'u-karthik',
    ]);
    expect(tabB!.followingRings[1].hasUnseen).toBe(true);

    // Watch u-priya's story inside For You.
    await act(async () => {
      tabA!.markStoryViewed('s-shared');
    });

    // Both For You AND Following consumer reflect gray seen ring & reordered strip immediately.
    expect(tabA!.forYouRings.map((r) => r.authorId)).toEqual([
      'u-me',
      'u-karthik',
      'u-priya',
    ]);
    expect(tabA!.forYouRings[2].ringState).toBe('seen');
    expect(tabB!.followingRings[1].ringState).toBe('seen');
    expect(tabB!.followingRings[1].hasUnseen).toBe(false);
    expect(tabB!.isStoryViewed('s-shared')).toBe(true);

    const upsertCall = fake.calls.find((c) => c.op === 'upsert');
    expect(upsertCall?.table).toBe('story_views');
    expect(upsertCall?.options).toEqual({ onConflict: 'story_id,viewer_id' });
    expect(readLocalViewedStoryIds(mem.storage)).toEqual(['s-shared']);

    await act(async () => {
      root.unmount();
    });
  });
});

describe('20261230140600_story_views_tracking.sql migration', () => {
  test('exists and is fully idempotent with RLS policies for select, insert, and upsert update', () => {
    const sqlPath = join(
      process.cwd(),
      'supabase/migrations/20261230140600_story_views_tracking.sql'
    );
    const sql = readFileSync(sqlPath, 'utf8');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.story_views');
    expect(sql).toContain('UNIQUE (story_id, viewer_id)');
    expect(sql).toContain('REFERENCES auth.users(id) ON DELETE CASCADE');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS story_views_viewer_viewed_at_idx');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS story_views_story_id_idx');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('DROP POLICY IF EXISTS "story_views_select_own"');
    expect(sql).toContain('DROP POLICY IF EXISTS "story_views_insert_own"');
    expect(sql).toContain('DROP POLICY IF EXISTS "story_views_update_own"');
    expect(sql).toContain('auth.uid() = viewer_id');
  });
});
