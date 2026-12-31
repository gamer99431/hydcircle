import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_CITY } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
import type { Follow } from '@/lib/types';
import type {
  HomeSearchResults,
  HomeSearchServiceOptions,
  HomeSearchSnapshotOptions,
  HomeSearchSourceOptions,
  SearchCircleResult,
  SearchStorageLike,
  SearchUserResult,
  SearchViewerProfile,
  SearchableCircle,
  SearchableProfile,
} from './types';

export const RECENT_SEARCHES_KEY = 'citycircle_recent_searches_v1';
export const MAX_RECENT_SEARCHES = 8;
export const HOME_SEARCH_DEBOUNCE_MS = 220;
export const HOME_SEARCH_LIMIT = 12;

const MAX_QUERY_LENGTH = 80;
const EMPTY_RESULTS: HomeSearchResults = { users: [], circles: [] };
const displayColumnCache = new WeakMap<object, Map<string, string | null>>();

export function sanitizeSearchQuery(raw: string | null | undefined): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .replace(/^[@#]+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_QUERY_LENGTH);
}

export function escapeIlikeTerm(term: string): string {
  return term.replace(/[\\%_*]/g, '\\$&');
}

export function buildIlikePattern(rawQuery: string): string {
  const clean = sanitizeSearchQuery(rawQuery);
  return `%${escapeIlikeTerm(clean)}%`;
}

export function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { name?: string; code?: string; message?: string };
  return (
    candidate.name === 'AbortError' ||
    candidate.code === 'ABORT_ERR' ||
    candidate.message === 'AbortError'
  );
}

function createAbortError(): Error {
  const error = new Error('Search aborted');
  error.name = 'AbortError';
  return error;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw createAbortError();
}

function isMissingColumnError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { code?: string; message?: string };
  if (
    candidate.code &&
    ['42703', 'PGRST204', 'PGRST205'].includes(candidate.code)
  ) {
    return true;
  }
  return /column .* does not exist|schema cache|could not find|unknown column/i.test(
    candidate.message ?? ''
  );
}

function readString(
  record: Record<string, unknown>,
  keys: readonly string[]
): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
    }
  }
  return null;
}

function readNumber(
  record: Record<string, unknown>,
  keys: readonly string[]
): number | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim()) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

function readBoolean(
  record: Record<string, unknown>,
  keys: readonly string[]
): boolean {
  for (const key of keys) {
    const value = record[key];
    if (value === true || value === 1 || value === 'true') return true;
    if (value === false || value === 0 || value === 'false') return false;
  }
  return false;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {};
}

function countFollowers(
  userId: string,
  follows?: readonly Follow[]
): number {
  if (!follows?.length) return 0;
  let total = 0;
  for (const follow of follows) {
    if (
      follow.following_id === userId &&
      follow.status === 'accepted'
    ) {
      total += 1;
    }
  }
  return total;
}

export function mapProfileToSearchUser(
  rawProfile: SearchableProfile | Record<string, unknown>,
  options: { follows?: readonly Follow[] } = {}
): SearchUserResult | null {
  const raw = asRecord(rawProfile);
  const id = readString(raw, ['id']);
  if (!id) return null;

  const username = readString(raw, ['username']) ?? '';
  if (!username) return null;

  const displayName =
    readString(raw, ['display_name', 'displayName', 'full_name', 'fullName', 'name']) ??
    username;
  const storedFollowerCount = readNumber(raw, [
    'followers_count',
    'follower_count',
    'followersCount',
    'followerCount',
  ]);
  const followerCount =
    storedFollowerCount !== null
      ? Math.max(0, Math.floor(storedFollowerCount))
      : countFollowers(id, options.follows);
  const isBlackTickVerified = readBoolean(raw, [
    'is_black_tick_verified',
    'isBlackTickVerified',
  ]);

  return {
    id,
    username,
    displayName,
    avatarUrl: readString(raw, ['avatar_url', 'avatarUrl']),
    avatarIcon: readString(raw, ['avatar_icon', 'avatarIcon']) ?? '🦊',
    followerCount,
    isBlackTickVerified,
    isPrivate: readBoolean(raw, ['is_private', 'isPrivate']),
  };
}

export function isMatureCircle(
  rawCircle: SearchableCircle | Record<string, unknown>
): boolean {
  const raw = asRecord(rawCircle);
  const matureFlags = [
    'is_mature',
    'isMature',
    'is_18_plus',
    'is18Plus',
    'is_18plus',
    'mature',
    'age_restricted',
    'ageRestricted',
    'mature_content',
  ];
  if (
    matureFlags.some((key) => {
      const value = raw[key];
      return value === true || value === 1 || value === 'true';
    })
  ) {
    return true;
  }
  const minAge = readNumber(raw, ['min_age', 'minAge', 'age_limit', 'ageLimit']);
  if (minAge !== null && minAge >= 18) return true;
  const audience = readString(raw, ['audience', 'content_rating']);
  return audience === 'mature' || audience === '18+' || audience === 'adult';
}

export function resolveShowMatureContent(
  viewer?: SearchViewerProfile | null,
  explicit?: boolean
): boolean {
  if (explicit === true) return true;
  if (!viewer) return false;
  return (
    viewer.show_mature_content === true || viewer.showMatureContent === true
  );
}

export function mapCircleToSearchCircle(
  rawCircle: SearchableCircle | Record<string, unknown>,
  options: {
    currentUserId?: string;
    memberUserIds?: ReadonlySet<string>;
    memberCount?: number;
  } = {}
): SearchCircleResult | null {
  const raw = asRecord(rawCircle);
  const slug = readString(raw, ['slug']);
  const id = readString(raw, ['id']) ?? slug;
  if (!id) return null;

  const name = readString(raw, ['name']) ?? slug ?? id;
  const storedMemberCount = readNumber(raw, [
    'member_count',
    'memberCount',
  ]);
  const memberCount = Math.max(
    0,
    Math.floor(
      Math.max(
        storedMemberCount ?? 0,
        options.memberCount ?? 0
      )
    )
  );
  const createdBy = readString(raw, ['created_by', 'createdBy']);
  const isJoined =
    Boolean(
      options.currentUserId &&
        options.memberUserIds?.has(options.currentUserId)
    ) || Boolean(options.currentUserId && createdBy === options.currentUserId);
  const visibility =
    readString(raw, ['visibility']) === 'private' ? 'private' : 'public';
  const displayName = name.trim();
  const monogram =
    Array.from(displayName.replace(/^[^a-z0-9]+/i, ''))[0]?.toUpperCase() ??
    Array.from(displayName)[0]?.toUpperCase() ??
    'C';

  return {
    id,
    name,
    slug: slug ?? id,
    description: readString(raw, ['description']) ?? '',
    citySlug: readString(raw, ['city_slug', 'citySlug']) ?? DEFAULT_CITY,
    category: readString(raw, ['category']) ?? undefined,
    memberCount,
    visibility,
    isJoined,
    isMature: isMatureCircle(raw),
    avatarUrl: readString(raw, ['avatar_url', 'avatarUrl', 'image_url', 'imageUrl']),
    monogram,
  };
}

function matchRank(values: readonly string[], term: string): number | null {
  if (!term) return null;
  let best: number | null = null;
  for (const value of values) {
    if (!value) continue;
    const lower = value.toLowerCase();
    let rank: number | null = null;
    if (lower === term) rank = 0;
    else if (lower.startsWith(term)) rank = 1;
    else if (lower.includes(term)) rank = 2;
    if (rank !== null && (best === null || rank < best)) best = rank;
  }
  return best;
}

export function searchUsersInSnapshot(
  profiles: readonly SearchableProfile[],
  options: HomeSearchSnapshotOptions
): SearchUserResult[] {
  const term = sanitizeSearchQuery(options.query).toLowerCase();
  if (!term) return [];

  const limit = options.limitPerSection ?? HOME_SEARCH_LIMIT;
  const ranked: Array<{ user: SearchUserResult; rank: number }> = [];
  const blocked = options.blockedIds;

  for (const rawProfile of profiles ?? []) {
    const raw = asRecord(rawProfile);
    const id = readString(raw, ['id']);
    if (!id) continue;
    if (options.currentUserId && id === options.currentUserId) continue;
    if (blocked?.has(id)) continue;
    if (readBoolean(raw, ['is_suspended', 'isSuspended'])) continue;

    const user = mapProfileToSearchUser(rawProfile, {
      follows: options.follows,
    });
    if (!user) continue;

    const rank = matchRank([user.username, user.displayName], term);
    if (rank === null) continue;
    ranked.push({ user, rank });
  }

  ranked.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.user.username.localeCompare(b.user.username);
  });

  return ranked.slice(0, limit).map((entry) => entry.user);
}

export function searchCirclesInSnapshot(
  circles: readonly SearchableCircle[],
  options: HomeSearchSnapshotOptions
): SearchCircleResult[] {
  const term = sanitizeSearchQuery(options.query).toLowerCase();
  if (!term) return [];

  const city = options.activeCity || DEFAULT_CITY;
  const showMatureContent = resolveShowMatureContent(
    options.viewer,
    options.showMatureContent
  );
  const limit = options.limitPerSection ?? HOME_SEARCH_LIMIT;
  const memberRowsByCircle = new Map<string, { count: number; userIds: Set<string> }>();
  for (const member of options.circleMembers ?? []) {
    const entry = memberRowsByCircle.get(member.circle_id) ?? {
      count: 0,
      userIds: new Set<string>(),
    };
    if (!entry.userIds.has(member.user_id)) {
      entry.userIds.add(member.user_id);
      entry.count += 1;
    }
    memberRowsByCircle.set(member.circle_id, entry);
  }

  const ranked: Array<{ circle: SearchCircleResult; rank: number }> = [];

  for (const rawCircle of circles ?? []) {
    const raw = asRecord(rawCircle);
    const circleCity = readString(raw, ['city_slug', 'citySlug']) ?? DEFAULT_CITY;
    if (circleCity !== city) continue;
    if (!showMatureContent && isMatureCircle(raw)) continue;

    const id = readString(raw, ['id']) ?? readString(raw, ['slug']);
    if (!id) continue;
    const memberInfo = memberRowsByCircle.get(id);
    const circle = mapCircleToSearchCircle(rawCircle, {
      currentUserId: options.currentUserId,
      memberUserIds: memberInfo?.userIds,
      memberCount: memberInfo?.count,
    });
    if (!circle) continue;

    const rank = matchRank([circle.name, circle.slug, circle.description], term);
    if (rank === null) continue;
    ranked.push({ circle, rank });
  }

  ranked.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    if (b.circle.memberCount !== a.circle.memberCount) {
      return b.circle.memberCount - a.circle.memberCount;
    }
    return a.circle.name.localeCompare(b.circle.name);
  });

  return ranked.slice(0, limit).map((entry) => entry.circle);
}

function toSnapshotOptions(
  query: string,
  options: HomeSearchSourceOptions
): HomeSearchSnapshotOptions {
  return {
    query,
    activeCity: options.activeCity,
    currentUserId: options.currentUserId,
    blockedIds: options.blockedIds,
    profiles: options.profiles,
    circles: options.circles,
    circleMembers: options.circleMembers,
    follows: options.follows,
    showMatureContent: options.showMatureContent,
    viewer: options.viewer,
    limitPerSection: options.limitPerSection,
  };
}

export function searchHomeInSnapshot(
  rawQuery: string,
  options: HomeSearchSourceOptions = {}
): HomeSearchResults {
  const query = sanitizeSearchQuery(rawQuery);
  if (!query) return { users: [], circles: [] };
  return {
    users: searchUsersInSnapshot(
      options.profiles ?? [],
      toSnapshotOptions(query, options)
    ),
    circles: searchCirclesInSnapshot(
      options.circles ?? [],
      toSnapshotOptions(query, options)
    ),
  };
}

async function resolveDisplayColumn(
  client: SupabaseClient,
  table: string,
  signal?: AbortSignal
): Promise<string | null> {
  const cacheKey = client as unknown as object;
  let tableCache = displayColumnCache.get(cacheKey);
  if (!tableCache) {
    tableCache = new Map<string, string | null>();
    displayColumnCache.set(cacheKey, tableCache);
  }
  if (tableCache.has(table)) return tableCache.get(table) ?? null;

  for (const column of ['display_name', 'full_name']) {
    let probe = client.from(table).select(column).limit(1);
    if (signal) probe = probe.abortSignal(signal);
    const { error } = await probe;
    throwIfAborted(signal);
    if (isAbortError(error)) throw error;
    if (!error) {
      tableCache.set(table, column);
      return column;
    }
    if (!isMissingColumnError(error)) {
      // Permission/transient errors should not permanently hide a real column.
      continue;
    }
  }

  tableCache.set(table, null);
  return null;
}

async function runUserIlikeQuery(
  client: SupabaseClient,
  table: string,
  column: string,
  pattern: string,
  options: HomeSearchServiceOptions,
  signal: AbortSignal | undefined,
  limit: number
): Promise<{ rows: Record<string, unknown>[]; error: unknown }> {
  let builder = client.from(table).select('*').ilike(column, pattern);
  if (options.currentUserId) builder = builder.neq('id', options.currentUserId);
  builder = builder.eq('is_suspended', false).limit(limit);
  if (signal) builder = builder.abortSignal(signal);
  const { data, error } = await builder;
  throwIfAborted(signal);
  if (isAbortError(error)) throw error;
  if (error) return { rows: [], error };
  return {
    rows: (data ?? []) as unknown as Record<string, unknown>[],
    error: null,
  };
}

async function queryUsersFromTable(
  client: SupabaseClient,
  table: string,
  query: string,
  options: HomeSearchServiceOptions,
  signal?: AbortSignal
): Promise<Record<string, unknown>[] | null> {
  const pattern = buildIlikePattern(query);
  const limit = Math.max(
    (options.limitPerSection ?? HOME_SEARCH_LIMIT) * 3,
    30
  );

  const displayColumnPromise = resolveDisplayColumn(client, table, signal);
  const usernameResult = await runUserIlikeQuery(
    client,
    table,
    'username',
    pattern,
    options,
    signal,
    limit
  );
  const displayColumn = await displayColumnPromise;

  if (usernameResult.error) return null;

  const rowsById = new Map<string, Record<string, unknown>>();
  for (const row of usernameResult.rows) {
    const id = readString(row, ['id']);
    if (id) rowsById.set(id, row);
  }

  if (displayColumn && displayColumn !== 'username') {
    const displayResult = await runUserIlikeQuery(
      client,
      table,
      displayColumn,
      pattern,
      options,
      signal,
      limit
    );
    if (!displayResult.error) {
      for (const row of displayResult.rows) {
        const id = readString(row, ['id']);
        if (id && !rowsById.has(id)) rowsById.set(id, row);
      }
    }
  }

  return Array.from(rowsById.values());
}

async function searchUsersLive(
  client: SupabaseClient,
  query: string,
  options: HomeSearchServiceOptions,
  signal?: AbortSignal
): Promise<SearchUserResult[]> {
  const primaryRows = await queryUsersFromTable(
    client,
    'profiles',
    query,
    options,
    signal
  );
  const merged = new Map<string, SearchableProfile>();
  for (const row of primaryRows ?? []) {
    const id = readString(row, ['id']);
    if (id) merged.set(id, row as unknown as SearchableProfile);
  }

  let fallbackRows: Record<string, unknown>[] | null = null;
  if (merged.size === 0) {
    fallbackRows = await queryUsersFromTable(
      client,
      'public_profiles',
      query,
      options,
      signal
    );
    for (const row of fallbackRows ?? []) {
      const id = readString(row, ['id']);
      if (id && !merged.has(id)) {
        merged.set(id, row as unknown as SearchableProfile);
      }
    }
  }

  if (
    primaryRows === null &&
    fallbackRows === null &&
    merged.size === 0 &&
    options.profiles
  ) {
    return searchUsersInSnapshot(
      options.profiles,
      toSnapshotOptions(query, options)
    );
  }

  return searchUsersInSnapshot(
    Array.from(merged.values()),
    toSnapshotOptions(query, options)
  );
}

async function runCircleIlikeQuery(
  client: SupabaseClient,
  column: string,
  pattern: string,
  city: string,
  signal: AbortSignal | undefined,
  limit: number
): Promise<{ rows: Record<string, unknown>[]; error: unknown }> {
  let builder = client
    .from('circles')
    .select('*')
    .eq('city_slug', city)
    .ilike(column, pattern)
    .limit(limit);
  if (signal) builder = builder.abortSignal(signal);
  const { data, error } = await builder;
  throwIfAborted(signal);
  if (isAbortError(error)) throw error;
  if (error) return { rows: [], error };
  return {
    rows: (data ?? []) as unknown as Record<string, unknown>[],
    error: null,
  };
}

async function searchCirclesLive(
  client: SupabaseClient,
  query: string,
  options: HomeSearchServiceOptions,
  signal?: AbortSignal
): Promise<SearchCircleResult[]> {
  const city = options.activeCity || DEFAULT_CITY;
  const pattern = buildIlikePattern(query);
  const limit = Math.max(
    (options.limitPerSection ?? HOME_SEARCH_LIMIT) * 3,
    30
  );
  const results = await Promise.all(
    ['name', 'slug', 'description'].map((column) =>
      runCircleIlikeQuery(client, column, pattern, city, signal, limit)
    )
  );

  const rowsById = new Map<string, SearchableCircle>();
  let succeeded = 0;
  for (const result of results) {
    if (result.error) continue;
    succeeded += 1;
    for (const row of result.rows) {
      const id = readString(row, ['id']) ?? readString(row, ['slug']);
      if (id && !rowsById.has(id)) {
        rowsById.set(id, row as unknown as SearchableCircle);
      }
    }
  }

  if (succeeded === 0 && options.circles) {
    return searchCirclesInSnapshot(
      options.circles,
      toSnapshotOptions(query, options)
    );
  }

  return searchCirclesInSnapshot(
    Array.from(rowsById.values()),
    toSnapshotOptions(query, options)
  );
}

export async function searchHome(
  rawQuery: string,
  options: HomeSearchServiceOptions = {}
): Promise<HomeSearchResults> {
  const query = sanitizeSearchQuery(rawQuery);
  if (!query) return { ...EMPTY_RESULTS, users: [], circles: [] };

  if (options.isLocalPreview) {
    return searchHomeInSnapshot(query, options);
  }

  const signal = options.signal;
  throwIfAborted(signal);
  const client = options.client ?? supabase;
  const [usersOutcome, circlesOutcome] = await Promise.allSettled([
    searchUsersLive(client, query, options, signal),
    searchCirclesLive(client, query, options, signal),
  ]);

  throwIfAborted(signal);
  for (const outcome of [usersOutcome, circlesOutcome]) {
    if (outcome.status === 'rejected' && isAbortError(outcome.reason)) {
      throw outcome.reason;
    }
  }

  const users =
    usersOutcome.status === 'fulfilled'
      ? usersOutcome.value
      : options.profiles
        ? searchUsersInSnapshot(
            options.profiles,
            toSnapshotOptions(query, options)
          )
        : [];
  const circles =
    circlesOutcome.status === 'fulfilled'
      ? circlesOutcome.value
      : options.circles
        ? searchCirclesInSnapshot(
            options.circles,
            toSnapshotOptions(query, options)
          )
        : [];

  return { users, circles };
}

export function isBlackTickEligible(
  followerCount: number,
  isBlackTickVerified?: boolean
): boolean {
  return followerCount >= 10_000 || isBlackTickVerified === true;
}

export function formatMemberCount(count: number): string {
  const safe = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  if (safe < 1000) {
    return `${safe} ${safe === 1 ? 'member' : 'members'}`;
  }

  const units: ReadonlyArray<{ value: number; suffix: string }> = [
    { value: 1_000_000_000, suffix: 'B' },
    { value: 1_000_000, suffix: 'M' },
    { value: 1_000, suffix: 'K' },
  ];

  for (let index = 0; index < units.length; index += 1) {
    const unit = units[index];
    if (safe < unit.value) continue;
    const scaled = safe / unit.value;
    const rounded = scaled >= 100 ? Math.round(scaled) : Math.round(scaled * 10) / 10;
    if (rounded >= 1000 && index > 0) {
      const larger = units[index - 1];
      const largerScaled = safe / larger.value;
      const largerRounded =
        largerScaled >= 100
          ? Math.round(largerScaled)
          : Math.round(largerScaled * 10) / 10;
      const largerText = Number.isInteger(largerRounded)
        ? String(largerRounded)
        : largerRounded.toFixed(1);
      return `${largerText}${larger.suffix} members`;
    }
    const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
    return `${text}${unit.suffix} members`;
  }

  return `${safe} members`;
}

function defaultStorage(): SearchStorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function resolveStorage(
  storage?: SearchStorageLike | null
): SearchStorageLike | null {
  return storage === undefined ? defaultStorage() : storage;
}

export function normalizeRecentSearches(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const clean = sanitizeSearchQuery(item);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= MAX_RECENT_SEARCHES) break;
  }
  return result;
}

export function readRecentSearches(
  storage?: SearchStorageLike | null
): string[] {
  const target = resolveStorage(storage);
  if (!target) return [];
  try {
    const raw = target.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    return normalizeRecentSearches(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function writeRecentSearches(
  list: readonly string[],
  storage?: SearchStorageLike | null
): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    target.setItem(
      RECENT_SEARCHES_KEY,
      JSON.stringify(normalizeRecentSearches(list))
    );
  } catch {
    // Storage may be unavailable (private mode / quota); keep UI responsive.
  }
}

export function addRecentSearch(
  list: readonly string[],
  rawQuery: string
): string[] {
  const clean = sanitizeSearchQuery(rawQuery);
  if (!clean) return normalizeRecentSearches(list);
  const key = clean.toLowerCase();
  const rest = normalizeRecentSearches(list).filter(
    (item) => item.toLowerCase() !== key
  );
  return [clean, ...rest].slice(0, MAX_RECENT_SEARCHES);
}

export function removeRecentSearch(
  list: readonly string[],
  rawQuery: string
): string[] {
  const key = sanitizeSearchQuery(rawQuery).toLowerCase();
  if (!key) return normalizeRecentSearches(list);
  return normalizeRecentSearches(list).filter(
    (item) => item.toLowerCase() !== key
  );
}

export function clearRecentSearches(
  storage?: SearchStorageLike | null
): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    target.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // Ignore storage failures.
  }
}
