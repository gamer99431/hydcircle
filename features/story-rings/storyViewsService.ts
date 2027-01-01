import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as defaultSupabase } from '@/lib/supabase';
import {
  STORY_VIEWS_STORAGE_KEY,
  type StoryViewRecord,
  type StoryViewsStorageLike,
} from './types';

const MAX_LOCAL_STORY_VIEW_IDS = 1000;
const REMOTE_STORY_VIEWS_LIMIT = 500;

function resolveStorage(
  storage?: StoryViewsStorageLike | null
): StoryViewsStorageLike | null {
  if (storage) return storage;
  if (typeof window !== 'undefined') {
    try {
      if (window.localStorage) return window.localStorage;
    } catch {
      return null;
    }
  }
  return null;
}

function dedupeStoryIds(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const item of values) {
    if (typeof item !== 'string') continue;
    const clean = item.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    ordered.push(clean);
  }
  return ordered.length > MAX_LOCAL_STORY_VIEW_IDS
    ? ordered.slice(ordered.length - MAX_LOCAL_STORY_VIEW_IDS)
    : ordered;
}

export function readLocalViewedStoryIds(
  storage?: StoryViewsStorageLike | null
): string[] {
  const target = resolveStorage(storage);
  if (!target) return [];
  try {
    const raw = target.getItem(STORY_VIEWS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return dedupeStoryIds(parsed);
    }
    if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as { ids?: unknown }).ids)
    ) {
      return dedupeStoryIds((parsed as { ids: unknown[] }).ids);
    }
    return [];
  } catch {
    return [];
  }
}

export function writeLocalViewedStoryIds(
  storyIds: Iterable<string>,
  storage?: StoryViewsStorageLike | null
): boolean {
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    const deduped = dedupeStoryIds(Array.from(storyIds));
    target.setItem(STORY_VIEWS_STORAGE_KEY, JSON.stringify(deduped));
    return true;
  } catch {
    return false;
  }
}

export function clearLocalViewedStoryIds(
  storage?: StoryViewsStorageLike | null
): boolean {
  const target = resolveStorage(storage);
  if (!target || typeof target.removeItem !== 'function') return false;
  try {
    target.removeItem(STORY_VIEWS_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export interface FetchViewedStoryIdsOptions {
  viewerId?: string | null;
  supabaseClient?: Pick<SupabaseClient, 'from'>;
  storage?: StoryViewsStorageLike | null;
  isLocalPreview?: boolean;
}

export async function fetchViewedStoryIds(
  options: FetchViewedStoryIdsOptions = {}
): Promise<Set<string>> {
  const {
    viewerId = null,
    supabaseClient = defaultSupabase,
    storage,
    isLocalPreview = false,
  } = options;

  const merged = new Set<string>(readLocalViewedStoryIds(storage));
  const cleanViewerId = typeof viewerId === 'string' ? viewerId.trim() : '';

  if (!cleanViewerId || isLocalPreview) {
    return merged;
  }

  try {
    const { data, error } = await supabaseClient
      .from('story_views')
      .select('story_id')
      .eq('viewer_id', cleanViewerId)
      .order('viewed_at', { ascending: false })
      .limit(REMOTE_STORY_VIEWS_LIMIT);

    if (error || !Array.isArray(data)) {
      return merged;
    }

    for (const row of data as { story_id?: unknown }[]) {
      if (typeof row?.story_id === 'string' && row.story_id.trim()) {
        merged.add(row.story_id.trim());
      }
    }

    writeLocalViewedStoryIds(merged, storage);
  } catch {
    // Gracefully keep local fallback IDs when offline or blocked.
  }

  return merged;
}

export interface UpsertStoryViewsOptions {
  viewerId?: string | null;
  storyIds: readonly string[];
  viewedAt?: string;
  supabaseClient?: Pick<SupabaseClient, 'from'>;
  storage?: StoryViewsStorageLike | null;
  isLocalPreview?: boolean;
}

export async function upsertStoryViews(
  options: UpsertStoryViewsOptions
): Promise<{ synced: boolean; storyIds: string[] }> {
  const {
    viewerId = null,
    storyIds,
    viewedAt = new Date().toISOString(),
    supabaseClient = defaultSupabase,
    storage,
    isLocalPreview = false,
  } = options;

  const cleanIds = dedupeStoryIds(storyIds);
  if (cleanIds.length === 0) {
    return { synced: true, storyIds: [] };
  }

  const localMerged = new Set<string>(readLocalViewedStoryIds(storage));
  for (const id of cleanIds) {
    localMerged.add(id);
  }
  writeLocalViewedStoryIds(localMerged, storage);

  const cleanViewerId = typeof viewerId === 'string' ? viewerId.trim() : '';
  if (!cleanViewerId || isLocalPreview) {
    return { synced: false, storyIds: cleanIds };
  }

  const rows: StoryViewRecord[] = cleanIds.map((storyId) => ({
    story_id: storyId,
    viewer_id: cleanViewerId,
    viewed_at: viewedAt,
  }));

  try {
    const { error } = await supabaseClient
      .from('story_views')
      .upsert(rows, { onConflict: 'story_id,viewer_id' });
    return { synced: !error, storyIds: cleanIds };
  } catch {
    return { synced: false, storyIds: cleanIds };
  }
}
