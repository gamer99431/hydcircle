import { DEFAULT_CITY } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
import type { CircleDiscussion, CircleMember } from '@/lib/types';
import {
  SIGNAL_WEIGHTS,
  formatMemberCount,
  getJoinedCirclesInSnapshot,
  isMatureCircle,
  normalizeDiscoveryCircle,
  resolveShowMatureContent,
  sanitizeCircleQuery,
  searchCirclesInSnapshot,
} from './interestScorer';
import type {
  CircleInterestSignal,
  CirclesDiscoveryServiceOptions,
  CirclesDiscoverySnapshotOptions,
  DiscoveryCircle,
  InterestSignalStorageLike,
  RecordCircleInterestSignalInput,
  RecordCircleInterestSignalOptions,
  SignalType,
  ToggleCircleMembershipInput,
  ToggleCircleMembershipResult,
} from './types';

export const INTEREST_SIGNALS_STORAGE_KEY =
  'citycircle_interest_signals_v1';
export const CIRCLES_DISCOVERY_DEBOUNCE_MS = 220;
export const MAX_LOCAL_INTEREST_SIGNALS = 200;

const VALID_SIGNAL_TYPES: readonly SignalType[] = [
  'view',
  'like',
  'search',
  'join',
];

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {};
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

function createAbortError(): Error {
  const error = new Error('Discovery request aborted');
  error.name = 'AbortError';
  return error;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw createAbortError();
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

function resolveStorage(
  storage?: InterestSignalStorageLike
): InterestSignalStorageLike | null {
  if (storage) return storage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function normalizeCircleInterestSignal(
  rawSignal: unknown
): CircleInterestSignal | null {
  const raw = asRecord(rawSignal);
  const signalType = readString(raw, ['signal_type', 'signalType']);
  if (
    !signalType ||
    !VALID_SIGNAL_TYPES.includes(signalType as SignalType)
  ) {
    return null;
  }
  const createdAt =
    readString(raw, ['created_at', 'createdAt']) ??
    new Date().toISOString();
  const userId = readString(raw, ['user_id', 'userId']) ?? 'local-user';
  const citySlug =
    readString(raw, ['city_slug', 'citySlug']) ?? DEFAULT_CITY;
  const weight =
    readNumber(raw, ['weight']) ?? SIGNAL_WEIGHTS[signalType as SignalType];
  const normalized: CircleInterestSignal = {
    user_id: userId,
    city_slug: citySlug,
    signal_type: signalType as SignalType,
    category: readString(raw, ['category']),
    keyword: readString(raw, ['keyword']),
    circle_id: readString(raw, ['circle_id', 'circleId']),
    weight,
    created_at: createdAt,
  };
  const id = readString(raw, ['id']);
  if (id) normalized.id = id;
  return normalized;
}

function filterSignals(
  signals: readonly CircleInterestSignal[],
  options: { userId?: string; citySlug?: string }
): CircleInterestSignal[] {
  const city = options.citySlug || DEFAULT_CITY;
  return signals
    .map(normalizeCircleInterestSignal)
    .filter((signal): signal is CircleInterestSignal => Boolean(signal))
    .filter((signal) => {
      if (options.userId && signal.user_id !== options.userId) return false;
      if ((signal.city_slug || DEFAULT_CITY) !== city) return false;
      return true;
    })
    .sort(
      (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
    );
}

export function readLocalInterestSignals(
  storage?: InterestSignalStorageLike,
  filters: { userId?: string; citySlug?: string } = {}
): CircleInterestSignal[] {
  const target = resolveStorage(storage);
  if (!target) return [];
  try {
    const raw = target.getItem(INTEREST_SIGNALS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return filterSignals(
      parsed as CircleInterestSignal[],
      filters
    ).slice(0, MAX_LOCAL_INTEREST_SIGNALS);
  } catch {
    return [];
  }
}

export function writeLocalInterestSignals(
  signals: readonly CircleInterestSignal[],
  storage?: InterestSignalStorageLike
): boolean {
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    const normalized = signals
      .map(normalizeCircleInterestSignal)
      .filter((signal): signal is CircleInterestSignal => Boolean(signal))
      .slice(0, MAX_LOCAL_INTEREST_SIGNALS);
    target.setItem(INTEREST_SIGNALS_STORAGE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

function appendLocalInterestSignal(
  signal: CircleInterestSignal,
  storage?: InterestSignalStorageLike
): boolean {
  const existing = readLocalInterestSignals(storage);
  const next = [
    signal,
    ...existing.filter(
      (item) =>
        !(
          item.user_id === signal.user_id &&
          item.city_slug === signal.city_slug &&
          item.signal_type === signal.signal_type &&
          item.circle_id === signal.circle_id &&
          item.category === signal.category &&
          item.keyword === signal.keyword &&
          item.created_at === signal.created_at
        )
    ),
  ].slice(0, MAX_LOCAL_INTEREST_SIGNALS);
  return writeLocalInterestSignals(next, storage);
}

export async function recordCircleInterestSignal(
  input: RecordCircleInterestSignalInput,
  options: RecordCircleInterestSignalOptions = {}
): Promise<boolean> {
  try {
    const signalType = input.signal_type ?? input.signalType;
    if (!signalType || !VALID_SIGNAL_TYPES.includes(signalType)) return false;
    const userId =
      (input.user_id ?? input.userId)?.trim() || 'local-user';
    const citySlug =
      (input.city_slug ?? input.citySlug)?.trim() || DEFAULT_CITY;
    const keywordRaw = input.keyword;
    const keyword =
      typeof keywordRaw === 'string' && keywordRaw.trim()
        ? sanitizeCircleQuery(keywordRaw).toLowerCase() || null
        : null;
    const category =
      typeof input.category === 'string' && input.category.trim()
        ? input.category.trim()
        : null;
    const circleId = input.circle_id ?? input.circleId ?? null;
    const createdAt = input.created_at ?? input.createdAt ?? new Date().toISOString();
    const signal: CircleInterestSignal = {
      user_id: userId,
      city_slug: citySlug,
      signal_type: signalType,
      category,
      keyword,
      circle_id: circleId,
      weight: SIGNAL_WEIGHTS[signalType],
      created_at: createdAt,
    };

    const isOnline =
      options.isOnline ??
      (typeof navigator === 'undefined' || navigator.onLine !== false);
    const shouldPersistRemote =
      !options.isLocalPreview &&
      options.isAuthenticated !== false &&
      isOnline &&
      userId !== 'local-user';
    const client = options.client ?? supabase;

    if (shouldPersistRemote) {
      try {
        const { error } = await client
          .from('circle_interest_signals')
          .insert({
            user_id: signal.user_id,
            city_slug: signal.city_slug,
            signal_type: signal.signal_type,
            category: signal.category,
            keyword: signal.keyword,
            circle_id: signal.circle_id,
            weight: signal.weight,
            created_at: signal.created_at,
          });
        if (!error) return true;
      } catch {
        // Fall through to local persistence below.
      }
    }

    return appendLocalInterestSignal(signal, options.storage);
  } catch {
    return false;
  }
}

function normalizeCircleMember(raw: unknown): CircleMember | null {
  const record = asRecord(raw);
  const circleId = readString(record, ['circle_id', 'circleId']);
  const userId = readString(record, ['user_id', 'userId']);
  if (!circleId || !userId) return null;
  const role = readString(record, ['role']) === 'admin' ? 'admin' : 'member';
  return {
    circle_id: circleId,
    user_id: userId,
    role,
    joined_at:
      readString(record, ['joined_at', 'joinedAt']) ??
      new Date().toISOString(),
  };
}

export async function toggleCircleMembership(
  input: ToggleCircleMembershipInput
): Promise<ToggleCircleMembershipResult> {
  const join = input.join ?? input.nextJoined ?? true;
  throwIfAborted(input.signal);
  const optimisticMember: CircleMember = {
    circle_id: input.circleId,
    user_id: input.userId,
    role: 'member',
    joined_at: new Date().toISOString(),
  };

  if (input.isLocalPreview) {
    return join
      ? { joined: true, member: optimisticMember }
      : { joined: false };
  }

  const client = input.client ?? supabase;
  if (join) {
    const { data, error } = await client
      .from('circle_members')
      .insert({
        circle_id: input.circleId,
        user_id: input.userId,
        role: 'member',
      })
      .select('*')
      .single();
    throwIfAborted(input.signal);
    if (error) throw new Error(error.message || 'Could not join circle.');
    return {
      joined: true,
      member: normalizeCircleMember(data) ?? optimisticMember,
    };
  }

  const { error } = await client
    .from('circle_members')
    .delete()
    .eq('circle_id', input.circleId)
    .eq('user_id', input.userId);
  throwIfAborted(input.signal);
  if (error) throw new Error(error.message || 'Could not leave circle.');
  return { joined: false };
}

function isVisibleCircle(
  circle: DiscoveryCircle,
  options: CirclesDiscoverySnapshotOptions
): boolean {
  const city = options.activeCity || DEFAULT_CITY;
  if ((circle.city_slug || DEFAULT_CITY) !== city) return false;
  const showMature = resolveShowMatureContent(
    options.viewer,
    options.showMatureContent
  );
  if (!showMature && isMatureCircle(circle)) return false;
  return true;
}

export async function fetchCandidateCircles(
  options: CirclesDiscoveryServiceOptions = {}
): Promise<DiscoveryCircle[]> {
  if (options.circles !== undefined || options.isLocalPreview) {
    return (options.circles ?? [])
      .map(normalizeDiscoveryCircle)
      .filter((circle): circle is DiscoveryCircle => Boolean(circle))
      .filter((circle) => isVisibleCircle(circle, options));
  }

  throwIfAborted(options.signal);
  const client = options.client ?? supabase;
  const city = options.activeCity || DEFAULT_CITY;
  let query = client
    .from('circles')
    .select('*')
    .eq('city_slug', city)
    .order('updated_at', { ascending: false });
  if (options.signal) query = query.abortSignal(options.signal);
  const { data, error } = await query;
  throwIfAborted(options.signal);
  if (error) return [];
  return ((data ?? []) as unknown[])
    .map(normalizeDiscoveryCircle)
    .filter((circle): circle is DiscoveryCircle => Boolean(circle))
    .filter((circle) => isVisibleCircle(circle, options));
}

async function fetchDiscussions(
  options: CirclesDiscoveryServiceOptions
): Promise<CircleDiscussion[]> {
  if (options.discussions !== undefined || options.isLocalPreview) {
    return [...(options.discussions ?? [])];
  }
  const client = options.client ?? supabase;
  let query = client
    .from('circle_discussions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);
  if (options.signal) query = query.abortSignal(options.signal);
  const { data, error } = await query;
  throwIfAborted(options.signal);
  if (error) return [];
  return (data ?? []) as unknown as CircleDiscussion[];
}

async function fetchCurrentUserMembers(
  options: CirclesDiscoveryServiceOptions
): Promise<CircleMember[]> {
  if (options.circleMembers !== undefined || options.isLocalPreview) {
    return [...(options.circleMembers ?? [])].filter(
      (member) =>
        !options.currentUserId || member.user_id === options.currentUserId
    );
  }
  const userId = options.currentUserId;
  if (!userId) return [];
  const client = options.client ?? supabase;
  let query = client
    .from('circle_members')
    .select('*')
    .eq('user_id', userId)
    .order('joined_at', { ascending: false });
  if (options.signal) query = query.abortSignal(options.signal);
  const { data, error } = await query;
  throwIfAborted(options.signal);
  if (error) return [];
  return (data ?? [])
    .map(normalizeCircleMember)
    .filter((member): member is CircleMember => Boolean(member));
}

export async function fetchJoinedCircles(
  options: CirclesDiscoveryServiceOptions = {}
): Promise<DiscoveryCircle[]> {
  if (
    options.isLocalPreview ||
    (options.circles !== undefined &&
      options.circleMembers !== undefined)
  ) {
    return getJoinedCirclesInSnapshot(
      options.circles ?? [],
      options.circleMembers ?? [],
      options
    );
  }

  const [circles, members, discussions] = await Promise.all([
    options.circles !== undefined
      ? Promise.resolve(options.circles)
      : fetchCandidateCircles(options),
    fetchCurrentUserMembers(options),
    fetchDiscussions(options),
  ]);
  return getJoinedCirclesInSnapshot(circles, members, {
    ...options,
    discussions,
  });
}

export async function fetchCircleInterestSignals(
  options: CirclesDiscoveryServiceOptions = {}
): Promise<CircleInterestSignal[]> {
  const userId = options.currentUserId ?? '';
  const citySlug = options.activeCity || DEFAULT_CITY;
  if (options.signals !== undefined) {
    return filterSignals(options.signals, {
      userId: userId || undefined,
      citySlug,
    });
  }

  if (options.isLocalPreview || !userId) {
    return readLocalInterestSignals(options.storage, {
      userId: userId || undefined,
      citySlug,
    });
  }

  throwIfAborted(options.signal);
  const client = options.client ?? supabase;
  let query = client
    .from('circle_interest_signals')
    .select('*')
    .eq('user_id', userId)
    .eq('city_slug', citySlug)
    .order('created_at', { ascending: false })
    .limit(MAX_LOCAL_INTEREST_SIGNALS);
  if (options.signal) query = query.abortSignal(options.signal);
  const { data, error } = await query;
  throwIfAborted(options.signal);
  if (error) {
    return readLocalInterestSignals(options.storage, {
      userId,
      citySlug,
    });
  }
  return filterSignals((data ?? []) as unknown as CircleInterestSignal[], {
    userId,
    citySlug,
  });
}

export async function searchDiscoveryCircles(
  query: string,
  options: CirclesDiscoveryServiceOptions = {}
): Promise<DiscoveryCircle[]> {
  const term = sanitizeCircleQuery(query);
  if (!term) return [];
  throwIfAborted(options.signal);

  if (options.circles !== undefined || options.isLocalPreview) {
    return searchCirclesInSnapshot(options.circles ?? [], term, options);
  }

  const candidates = await fetchCandidateCircles(options);
  throwIfAborted(options.signal);
  return searchCirclesInSnapshot(candidates, term, options);
}

export interface CirclesDiscoveryDataBundle {
  circles: DiscoveryCircle[];
  circleMembers: CircleMember[];
  discussions: CircleDiscussion[];
  signals: CircleInterestSignal[];
}

export async function fetchCirclesDiscoveryData(
  options: CirclesDiscoveryServiceOptions = {}
): Promise<CirclesDiscoveryDataBundle> {
  const [circles, members, discussions, signals] = await Promise.all([
    fetchCandidateCircles(options),
    fetchCurrentUserMembers(options),
    fetchDiscussions(options),
    fetchCircleInterestSignals(options),
  ]);
  return {
    circles,
    circleMembers: members,
    discussions,
    signals,
  };
}

export { formatMemberCount };
