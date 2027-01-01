'use client';

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  useCallback,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from 'react';
import { groupStoriesByAuthor, markAuthorStoriesViewed } from './storyRingUtils';
import {
  fetchViewedStoryIds,
  readLocalViewedStoryIds,
  upsertStoryViews,
  writeLocalViewedStoryIds,
} from './storyViewsService';
import {
  STORY_VIEWS_STORAGE_KEY,
  type StoryAuthorProfileLike,
  type StoryItem,
  type StoryRingUser,
  type StoryViewsStorageLike,
} from './types';

type Listener = () => void;

const EMPTY_SET: ReadonlySet<string> = new Set<string>();
const listeners = new Set<Listener>();

let storeHydrated = false;
let storeStorageRef: StoryViewsStorageLike | null = null;
let storeSnapshot: ReadonlySet<string> = EMPTY_SET;
let bridgeWindow: Window | null = null;
let bridgeHandler: ((event: StorageEvent) => void) | null = null;

function getClientStorage(
  override?: StoryViewsStorageLike | null
): StoryViewsStorageLike | null {
  if (override) return override;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function emit() {
  for (const listener of Array.from(listeners)) {
    listener();
  }
}

function ensureStorageBridge() {
  if (typeof window === 'undefined') return;
  if (bridgeWindow === window && bridgeHandler) return;
  if (bridgeWindow && bridgeHandler) {
    bridgeWindow.removeEventListener('storage', bridgeHandler);
  }
  bridgeWindow = window;
  bridgeHandler = (event: StorageEvent) => {
    if (event.key !== null && event.key !== STORY_VIEWS_STORAGE_KEY) return;
    const ids = readLocalViewedStoryIds();
    storeHydrated = true;
    storeSnapshot = new Set(ids);
    emit();
  };
  window.addEventListener('storage', bridgeHandler);
}

function subscribe(listener: Listener): () => void {
  ensureStorageBridge();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getServerSnapshot(): ReadonlySet<string> {
  return EMPTY_SET;
}

function getSnapshot(
  storage?: StoryViewsStorageLike | null
): ReadonlySet<string> {
  const target = getClientStorage(storage);
  if (!target) return storeSnapshot;

  if (!storeHydrated || storeStorageRef !== target) {
    storeHydrated = true;
    storeStorageRef = target;
    storeSnapshot = new Set(readLocalViewedStoryIds(target));
  }
  return storeSnapshot;
}

function mergeIntoStore(
  ids: readonly string[],
  storage?: StoryViewsStorageLike | null
): boolean {
  const current = getSnapshot(storage);
  let changed = false;
  for (const rawId of ids) {
    const clean = typeof rawId === 'string' ? rawId.trim() : '';
    if (clean && !current.has(clean)) {
      changed = true;
      break;
    }
  }
  if (!changed) return false;

  const next = markAuthorStoriesViewed(current, ids);
  storeHydrated = true;
  storeStorageRef = getClientStorage(storage);
  storeSnapshot = next;
  writeLocalViewedStoryIds(next, storage);
  emit();
  return true;
}

export function resetStoryRingsStore(): void {
  if (bridgeWindow && bridgeHandler) {
    bridgeWindow.removeEventListener('storage', bridgeHandler);
  }
  bridgeWindow = null;
  bridgeHandler = null;
  storeHydrated = false;
  storeStorageRef = null;
  storeSnapshot = EMPTY_SET;
  listeners.clear();
}

export interface UseStoryRingsOptions<TStory extends StoryItem = StoryItem> {
  currentUserId: string;
  forYouStories?: readonly TStory[];
  followingStories?: readonly TStory[];
  stories?: readonly TStory[];
  authorsById?: Record<string, StoryAuthorProfileLike | undefined>;
  currentUserProfile?: StoryAuthorProfileLike | null;
  initialViewedStoryIds?: readonly string[] | ReadonlySet<string>;
  isLocalPreview?: boolean;
  supabaseClient?: Pick<SupabaseClient, 'from'>;
  storage?: StoryViewsStorageLike | null;
}

export interface UseStoryRingsResult<TStory extends StoryItem = StoryItem> {
  viewedStoryIds: ReadonlySet<string>;
  forYouRings: StoryRingUser<TStory>[];
  followingRings: StoryRingUser<TStory>[];
  rings: StoryRingUser<TStory>[];
  markStoryViewed: (storyId: string) => void;
  markUserStoriesViewed: (storyIds: readonly string[]) => void;
  isStoryViewed: (storyId: string) => boolean;
}

export function useStoryRings<TStory extends StoryItem = StoryItem>(
  options: UseStoryRingsOptions<TStory>
): UseStoryRingsResult<TStory> {
  const {
    currentUserId,
    forYouStories = [],
    followingStories = [],
    stories = [],
    authorsById = {},
    currentUserProfile = null,
    initialViewedStoryIds,
    isLocalPreview = false,
    supabaseClient,
    storage,
  } = options;

  const subscribeFn = subscribe;
  const snapshotFn = useCallback(() => getSnapshot(storage), [storage]);
  const viewedStoryIds = useSyncExternalStore(
    subscribeFn,
    snapshotFn,
    getServerSnapshot
  );

  // Merge caller-supplied initial IDs and fetch remote story_views once per viewer.
  useEffect(() => {
    let active = true;
    const seedIds = initialViewedStoryIds
      ? Array.from(initialViewedStoryIds)
      : [];
    if (seedIds.length > 0) {
      mergeIntoStore(seedIds, storage);
    }

    if (!currentUserId || isLocalPreview) {
      return () => {
        active = false;
      };
    }

    void fetchViewedStoryIds({
      viewerId: currentUserId,
      supabaseClient,
      storage,
      isLocalPreview,
    }).then((fetched) => {
      if (!active || fetched.size === 0) return;
      mergeIntoStore(Array.from(fetched), storage);
    });

    return () => {
      active = false;
    };
  }, [
    currentUserId,
    initialViewedStoryIds,
    isLocalPreview,
    storage,
    supabaseClient,
  ]);

  const markUserStoriesViewed = useCallback(
    (storyIds: readonly string[]) => {
      const cleanIds = storyIds
        .map((id) => (typeof id === 'string' ? id.trim() : ''))
        .filter(Boolean);
      if (cleanIds.length === 0) return;

      mergeIntoStore(cleanIds, storage);
      void upsertStoryViews({
        viewerId: currentUserId,
        storyIds: cleanIds,
        supabaseClient,
        storage,
        isLocalPreview,
      });
    },
    [currentUserId, isLocalPreview, storage, supabaseClient]
  );

  const markStoryViewed = useCallback(
    (storyId: string) => {
      const clean = typeof storyId === 'string' ? storyId.trim() : '';
      if (!clean) return;
      markUserStoriesViewed([clean]);
    },
    [markUserStoriesViewed]
  );

  const isStoryViewed = useCallback(
    (storyId: string) => viewedStoryIds.has(storyId),
    [viewedStoryIds]
  );

  const forYouRings = useMemo(
    () =>
      groupStoriesByAuthor(forYouStories, viewedStoryIds, currentUserId, {
        authorsById,
        currentUserProfile,
      }),
    [authorsById, currentUserId, currentUserProfile, forYouStories, viewedStoryIds]
  );

  const followingRings = useMemo(
    () =>
      groupStoriesByAuthor(followingStories, viewedStoryIds, currentUserId, {
        authorsById,
        currentUserProfile,
      }),
    [
      authorsById,
      currentUserId,
      currentUserProfile,
      followingStories,
      viewedStoryIds,
    ]
  );

  const rings = useMemo(
    () =>
      groupStoriesByAuthor(stories, viewedStoryIds, currentUserId, {
        authorsById,
        currentUserProfile,
      }),
    [authorsById, currentUserId, currentUserProfile, stories, viewedStoryIds]
  );

  return {
    viewedStoryIds,
    forYouRings,
    followingRings,
    rings,
    markStoryViewed,
    markUserStoriesViewed,
    isStoryViewed,
  };
}
