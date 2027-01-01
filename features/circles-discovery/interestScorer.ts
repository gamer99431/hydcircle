import { DEFAULT_CITY } from '@/lib/constants';
import type {
  CircleCategory,
  CircleDiscussion,
  CircleMember,
  CircleVisibility,
} from '@/lib/types';
import type {
  CircleInterestSignal,
  CircleSearchSnapshotOptions,
  DiscoveryCircle,
  DiscoveryViewerProfile,
  JoinedCirclesOptions,
  RankSuggestedCirclesOptions,
  SignalType,
  SuggestedCircle,
} from './types';

export const SIGNAL_WEIGHTS: Record<SignalType, number> = {
  join: 4.0,
  like: 2.5,
  search: 2.0,
  view: 1.0,
};

export const RECENCY_HALF_LIFE_DAYS = 14;
export const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_QUERY_LENGTH = 80;
const DEFAULT_CITY_NAME = 'Hyderabad';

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

function readBoolean(
  record: Record<string, unknown>,
  keys: readonly string[]
): boolean | null {
  for (const key of keys) {
    const value = record[key];
    if (value === true || value === 1 || value === 'true') return true;
    if (value === false || value === 0 || value === 'false') return false;
  }
  return null;
}

export function sanitizeCircleQuery(raw: string | null | undefined): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .replace(/^[@#]+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_QUERY_LENGTH);
}

export function formatMemberCount(count: number): string {
  const value = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  if (value < 1_000) return String(value);
  const format = (amount: number) => {
    const rounded = amount >= 100 ? amount.toFixed(0) : amount.toFixed(1);
    return rounded.replace(/\.0$/, '');
  };
  if (value < 1_000_000) return `${format(value / 1_000)}K`;
  if (value < 1_000_000_000) return `${format(value / 1_000_000)}M`;
  return `${format(value / 1_000_000_000)}B`;
}

export const formatCompactMemberCount = formatMemberCount;

export function resolveShowMatureContent(
  viewer?: DiscoveryViewerProfile | null,
  explicit?: boolean
): boolean {
  if (explicit === true) return true;
  if (!viewer) return false;
  return (
    viewer.show_mature_content === true || viewer.showMatureContent === true
  );
}

export function isMatureCircle(
  rawCircle: DiscoveryCircle | Record<string, unknown>
): boolean {
  const raw = asRecord(rawCircle);
  const flags = [
    'is_mature',
    'isMature',
    'is_18_plus',
    'is18Plus',
    'is_18plus',
    'is_adult',
    'isAdult',
    'mature',
    'adult',
    'age_restricted',
    'ageRestricted',
    'mature_content',
    'is_nsfw',
    'isNsfw',
  ];
  if (flags.some((key) => readBoolean(raw, [key]) === true)) return true;
  const minAge = readNumber(raw, [
    'min_age',
    'minAge',
    'age_limit',
    'ageLimit',
    'minimum_age',
    'age_gate',
  ]);
  if (minAge !== null && minAge >= 18) return true;
  const audience = readString(raw, [
    'audience',
    'content_rating',
    'age_rating',
    'rating',
    'category',
  ]);
  if (!audience) return false;
  const normalizedAudience = audience.toLowerCase();
  return (
    normalizedAudience === 'mature' ||
    normalizedAudience === '18+' ||
    normalizedAudience === 'adult' ||
    normalizedAudience === 'r18' ||
    normalizedAudience === 'nsfw'
  );
}

export function normalizeDiscoveryCircle(
  rawCircle: unknown
): DiscoveryCircle | null {
  const raw = asRecord(rawCircle);
  const id = readString(raw, ['id']) ?? readString(raw, ['slug']);
  if (!id) return null;
  const slug = readString(raw, ['slug']) ?? id;
  const name = readString(raw, ['name']) ?? slug;
  const visibilityValue = readString(raw, ['visibility']);
  const visibility: CircleVisibility =
    visibilityValue === 'private' ? 'private' : 'public';
  const category = (readString(raw, ['category']) ??
    'Events') as CircleCategory;
  const memberCount = Math.max(
    0,
    Math.floor(readNumber(raw, ['member_count', 'memberCount']) ?? 0)
  );
  const createdAt =
    readString(raw, ['created_at', 'createdAt']) ??
    new Date(0).toISOString();

  return {
    ...(raw as unknown as DiscoveryCircle),
    id,
    city_slug:
      readString(raw, ['city_slug', 'citySlug']) ?? DEFAULT_CITY,
    name,
    slug,
    category,
    description: readString(raw, ['description']) ?? '',
    visibility,
    join_question:
      readString(raw, ['join_question', 'joinQuestion']) ?? '',
    member_count: memberCount,
    created_by: readString(raw, ['created_by', 'createdBy']),
    created_at: createdAt,
    updated_at: readString(raw, ['updated_at', 'updatedAt']) ?? undefined,
    is_mature: isMatureCircle(raw),
  };
}

export function recencyDecay(
  createdAt: string | number | Date,
  nowMs: number = Date.now(),
  halfLifeDays: number = RECENCY_HALF_LIFE_DAYS
): number {
  const createdMs =
    typeof createdAt === 'number'
      ? createdAt
      : createdAt instanceof Date
        ? createdAt.getTime()
        : Date.parse(createdAt);
  if (!Number.isFinite(createdMs)) return 0;
  const safeHalfLife =
    Number.isFinite(halfLifeDays) && halfLifeDays > 0
      ? halfLifeDays
      : RECENCY_HALF_LIFE_DAYS;
  const ageMs = Math.max(0, nowMs - createdMs);
  return Math.pow(0.5, ageMs / (safeHalfLife * DAY_MS));
}

export function getSignalBaseWeight(signal: CircleInterestSignal): number {
  // The table default is 1.0; always derive the canonical hierarchy from the
  // signal type so persisted defaults cannot weaken join/like/search signals.
  return SIGNAL_WEIGHTS[signal.signal_type] ?? 1;
}

export function signalDecayWeight(
  signal: CircleInterestSignal,
  nowMs: number = Date.now(),
  halfLifeDays: number = RECENCY_HALF_LIFE_DAYS
): number {
  return (
    getSignalBaseWeight(signal) *
    recencyDecay(signal.created_at, nowMs, halfLifeDays)
  );
}

export const getSignalWeight = signalDecayWeight;

function normalizeText(value: string | null | undefined): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function getCircleCategoriesList(circle: DiscoveryCircle): string[] {
  const list = Array.isArray(circle.categories)
    ? circle.categories.filter(
        (item): item is string => typeof item === 'string' && Boolean(item.trim())
      )
    : [];
  if (circle.category && !list.includes(circle.category)) {
    return [circle.category, ...list];
  }
  return list.length > 0 ? list : circle.category ? [circle.category] : [];
}

function getCircleSearchText(circle: DiscoveryCircle): string {
  return [
    circle.name,
    circle.slug.replace(/[-_]+/g, ' '),
    circle.description,
    ...getCircleCategoriesList(circle),
  ]
    .join(' ')
    .toLowerCase();
}

function keywordMatchesCircle(
  keyword: string,
  circle: DiscoveryCircle
): boolean {
  const clean = normalizeText(keyword);
  if (!clean) return false;
  const haystack = getCircleSearchText(circle);
  if (haystack.includes(clean)) return true;
  const tokens = clean.split(' ').filter((token) => token.length >= 3);
  if (tokens.length <= 1) return false;
  return tokens.some((token) => haystack.includes(token));
}

function toIdSet(
  value: ReadonlySet<string> | readonly string[] | undefined
): Set<string> {
  if (!value) return new Set();
  return value instanceof Set ? new Set(value) : new Set(value);
}

function collectJoinedIds(
  circles: readonly DiscoveryCircle[],
  options: RankSuggestedCirclesOptions
): Set<string> {
  const joined = toIdSet(options.joinedCircleIds);
  for (const id of toIdSet(options.joinedIds)) joined.add(id);
  if (options.currentUserId) {
    for (const member of options.circleMembers ?? []) {
      if (member.user_id === options.currentUserId) {
        joined.add(member.circle_id);
      }
    }
    for (const circle of circles) {
      if (circle.created_by === options.currentUserId) joined.add(circle.id);
    }
  }
  for (const circle of circles) {
    if (circle.isJoined === true) joined.add(circle.id);
  }
  return joined;
}

function getRecentActivityMs(circle: DiscoveryCircle): number {
  const candidates = [
    circle.last_activity_at,
    circle.updated_at,
    circle.created_at,
  ];
  let best = 0;
  for (const value of candidates) {
    if (!value) continue;
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed) && parsed > best) best = parsed;
  }
  return best;
}

function getCityDisplayName(citySlug: string, cityName?: string): string {
  if (cityName && cityName.trim()) return cityName.trim();
  if (citySlug === DEFAULT_CITY) return DEFAULT_CITY_NAME;
  return citySlug
    .split('-')
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ');
}

interface RankedSuggestionInternal {
  item: SuggestedCircle;
  recentMs: number;
}

export function rankSuggestedCircles(
  circles: readonly DiscoveryCircle[],
  signalsOrOptions:
    | readonly CircleInterestSignal[]
    | RankSuggestedCirclesOptions = [],
  extraOptions: RankSuggestedCirclesOptions = {}
): SuggestedCircle[] {
  const options: RankSuggestedCirclesOptions = Array.isArray(signalsOrOptions)
    ? { ...extraOptions, signals: signalsOrOptions as CircleInterestSignal[] }
    : (signalsOrOptions as RankSuggestedCirclesOptions);
  const city = options.activeCity || DEFAULT_CITY;
  const showMatureContent = resolveShowMatureContent(
    options.viewer,
    options.showMatureContent
  );
  const nowMs = options.nowMs ?? Date.now();
  const halfLifeDays = options.halfLifeDays ?? RECENCY_HALF_LIFE_DAYS;
  const cityName = getCityDisplayName(city, options.cityName);
  const joinedIds = collectJoinedIds(circles, options);
  const effectiveSignals = (options.signals ?? []).filter((signal) => {
    if (!signal || !(signal.signal_type in SIGNAL_WEIGHTS)) return false;
    const signalCity = signal.city_slug || DEFAULT_CITY;
    return signalCity === city;
  });

  const ranked: RankedSuggestionInternal[] = [];

  for (const rawCircle of circles ?? []) {
    const circle = normalizeDiscoveryCircle(rawCircle);
    if (!circle) continue;
    if ((circle.city_slug || DEFAULT_CITY) !== city) continue;
    if (!showMatureContent && isMatureCircle(circle)) continue;
    if (joinedIds.has(circle.id)) continue;

    let directScore = 0;
    let categoryScore = 0;
    let keywordScore = 0;
    const matchedCategories = new Set<string>();
    const matchedKeywords = new Set<string>();
    const circleCategories = getCircleCategoriesList(circle);
    const normalizedCircleCategories = new Map(
      circleCategories.map((cat) => [normalizeText(cat), cat])
    );

    for (const signal of effectiveSignals) {
      const weight = signalDecayWeight(signal, nowMs, halfLifeDays);
      if (!(weight > 0)) continue;

      if (signal.circle_id && signal.circle_id === circle.id) {
        directScore += weight;
      }

      const signalCategory = normalizeText(signal.category);
      const matchedCategoryLabel = signalCategory
        ? normalizedCircleCategories.get(signalCategory)
        : undefined;
      if (matchedCategoryLabel) {
        categoryScore += weight;
        matchedCategories.add(matchedCategoryLabel);
      }

      const signalKeyword = normalizeText(signal.keyword);
      if (signalKeyword && keywordMatchesCircle(signalKeyword, circle)) {
        keywordScore += weight;
        matchedKeywords.add(signalKeyword);
      }
    }

    const affinityScore = directScore + categoryScore + keywordScore;
    const memberCount = Math.max(0, Math.floor(circle.member_count ?? 0));
    const recentMs = getRecentActivityMs(circle);
    const activityDecay = recentMs
      ? recencyDecay(recentMs, nowMs, 30)
      : 0;
    const popularityScore = Math.log10(memberCount + 1) + activityDecay * 0.25;
    const score =
      affinityScore > 0
        ? affinityScore * 1_000 + popularityScore
        : popularityScore;
    const reasonKind =
      affinityScore > 0
        ? 'interest'
        : 'popular';
    const reason =
      reasonKind === 'interest'
        ? 'Matches your interests'
        : `Popular in ${cityName}`;

    ranked.push({
      item: {
        ...circle,
        score: Number(score.toFixed(6)),
        affinityScore: Number(affinityScore.toFixed(6)),
        popularityScore: Number(popularityScore.toFixed(6)),
        reason,
        reasonKind,
        matchedCategories: Array.from(matchedCategories),
        matchedKeywords: Array.from(matchedKeywords),
        isJoined: false,
      },
      recentMs,
    });
  }

  ranked.sort((a, b) => {
    if (b.item.score !== a.item.score) return b.item.score - a.item.score;
    if (b.item.member_count !== a.item.member_count) {
      return b.item.member_count - a.item.member_count;
    }
    if (b.recentMs !== a.recentMs) return b.recentMs - a.recentMs;
    const nameOrder = a.item.name.localeCompare(b.item.name);
    if (nameOrder !== 0) return nameOrder;
    return a.item.id.localeCompare(b.item.id);
  });

  const limit =
    typeof options.limit === 'number' && options.limit > 0
      ? Math.floor(options.limit)
      : ranked.length;
  return ranked.slice(0, limit).map((entry) => entry.item);
}

export const getSuggestedCircles = rankSuggestedCircles;
export const computeCircleSuggestions = rankSuggestedCircles;

export function getJoinedCirclesInSnapshot(
  circles: readonly DiscoveryCircle[],
  members: readonly CircleMember[] = [],
  options: JoinedCirclesOptions = {}
): DiscoveryCircle[] {
  const city = options.activeCity || DEFAULT_CITY;
  const userId = options.currentUserId ?? '';
  const showMatureContent = resolveShowMatureContent(
    options.viewer,
    options.showMatureContent
  );
  const pinnedIds = toIdSet(options.pinnedCircleIds);
  const joinedAtByCircle = new Map<string, string>();
  const joinedCircleIds = new Set<string>();

  for (const member of members) {
    if (!userId || member.user_id !== userId) continue;
    joinedCircleIds.add(member.circle_id);
    if (!joinedAtByCircle.has(member.circle_id)) {
      joinedAtByCircle.set(member.circle_id, member.joined_at);
    }
  }

  const activityByCircle = new Map<string, number>();
  for (const discussion of options.discussions ?? []) {
    const timestamp = Date.parse(discussion.created_at);
    if (!Number.isFinite(timestamp)) continue;
    const current = activityByCircle.get(discussion.circle_id) ?? 0;
    if (timestamp > current) {
      activityByCircle.set(discussion.circle_id, timestamp);
    }
  }

  const joined: Array<{
    circle: DiscoveryCircle;
    pinned: boolean;
    activityMs: number;
    joinedMs: number;
  }> = [];

  for (const rawCircle of circles ?? []) {
    const circle = normalizeDiscoveryCircle(rawCircle);
    if (!circle) continue;
    if ((circle.city_slug || DEFAULT_CITY) !== city) continue;
    if (!showMatureContent && isMatureCircle(circle)) continue;

    const isCreator =
      Boolean(userId) && circle.created_by === userId;
    const isMember =
      joinedCircleIds.has(circle.id) || circle.isJoined === true || isCreator;
    if (!isMember) continue;

    const joinedAt =
      joinedAtByCircle.get(circle.id) ??
      circle.joined_at ??
      circle.created_at;
    const joinedMs = Date.parse(joinedAt);
    let activityMs = Number.isFinite(joinedMs) ? joinedMs : 0;
    const updatedMs = Date.parse(circle.updated_at ?? '');
    if (Number.isFinite(updatedMs)) activityMs = Math.max(activityMs, updatedMs);
    const createdMs = Date.parse(circle.created_at);
    if (Number.isFinite(createdMs)) activityMs = Math.max(activityMs, createdMs);
    const discussionMs = activityByCircle.get(circle.id) ?? 0;
    if (discussionMs > activityMs) activityMs = discussionMs;
    const lastActivityAt =
      circle.last_activity_at ??
      (activityMs > 0 ? new Date(activityMs).toISOString() : undefined);
    if (lastActivityAt) {
      const explicitMs = Date.parse(lastActivityAt);
      if (Number.isFinite(explicitMs)) activityMs = Math.max(activityMs, explicitMs);
    }

    const pinned =
      pinnedIds.has(circle.id) ||
      circle.is_pinned === true ||
      Boolean(circle.pinned_at);

    joined.push({
      circle: {
        ...circle,
        joined_at: joinedAt,
        last_activity_at: lastActivityAt,
        isJoined: true,
      },
      pinned,
      activityMs,
      joinedMs: Number.isFinite(joinedMs) ? joinedMs : 0,
    });
  }

  joined.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (b.activityMs !== a.activityMs) return b.activityMs - a.activityMs;
    if (b.joinedMs !== a.joinedMs) return b.joinedMs - a.joinedMs;
    if (b.circle.member_count !== a.circle.member_count) {
      return b.circle.member_count - a.circle.member_count;
    }
    const nameOrder = a.circle.name.localeCompare(b.circle.name);
    if (nameOrder !== 0) return nameOrder;
    return a.circle.id.localeCompare(b.circle.id);
  });

  return joined.map((entry) => entry.circle);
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

export function searchCirclesInSnapshot(
  circles: readonly DiscoveryCircle[],
  query: string,
  options: CircleSearchSnapshotOptions = {}
): DiscoveryCircle[] {
  const term = sanitizeCircleQuery(query).toLowerCase();
  if (!term) return [];
  const city = options.activeCity || DEFAULT_CITY;
  const showMatureContent = resolveShowMatureContent(
    options.viewer,
    options.showMatureContent
  );
  const ranked: Array<{ circle: DiscoveryCircle; rank: number }> = [];

  for (const rawCircle of circles ?? []) {
    const circle = normalizeDiscoveryCircle(rawCircle);
    if (!circle) continue;
    if ((circle.city_slug || DEFAULT_CITY) !== city) continue;
    if (!showMatureContent && isMatureCircle(circle)) continue;
    const rank = matchRank(
      [
        circle.name,
        circle.slug,
        circle.slug.replace(/[-_]+/g, ' '),
        circle.description,
        circle.category,
      ],
      term
    );
    if (rank === null) continue;
    ranked.push({ circle, rank });
  }

  ranked.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    if (b.circle.member_count !== a.circle.member_count) {
      return b.circle.member_count - a.circle.member_count;
    }
    const nameOrder = a.circle.name.localeCompare(b.circle.name);
    if (nameOrder !== 0) return nameOrder;
    return a.circle.id.localeCompare(b.circle.id);
  });

  const limit =
    typeof options.limit === 'number' && options.limit > 0
      ? Math.floor(options.limit)
      : ranked.length;
  return ranked.slice(0, limit).map((entry) => entry.circle);
}

export const searchDiscoveryCirclesInSnapshot = searchCirclesInSnapshot;

export function sortDiscussionsForActivity(
  discussions: readonly CircleDiscussion[]
): CircleDiscussion[] {
  return [...discussions].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
  );
}
