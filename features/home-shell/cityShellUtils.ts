import { DEFAULT_CITY } from '@/lib/constants';
import type {
  CityOption,
  SidebarActionId,
  SidebarItem,
} from './types';

export const ACTIVE_CITY_STORAGE_KEY = 'citycircle_active_city_v1';
export const ACTIVE_CITY_SLUG_STORAGE_KEY = ACTIVE_CITY_STORAGE_KEY;
export const DEFAULT_ACTIVE_CITY_SLUG = DEFAULT_CITY;
export const INVITE_FRIENDS_URL = 'https://hydcircle-nine.vercel.app/';
export const INVITE_URL = INVITE_FRIENDS_URL;
export const VERIFICATION_FOLLOWER_THRESHOLD = 10_000;

export const DEFAULT_CITY_OPTIONS: CityOption[] = [
  { slug: 'hyderabad', name: 'Hyderabad', isLive: true },
  { slug: 'bengaluru', name: 'Bengaluru', isLive: false },
  { slug: 'mumbai', name: 'Mumbai', isLive: false },
  { slug: 'delhi-ncr', name: 'Delhi NCR', isLive: false },
  { slug: 'pune', name: 'Pune', isLive: false },
  { slug: 'chennai', name: 'Chennai', isLive: false },
];

export interface CityStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

interface CityOptionInputLike {
  slug?: unknown;
  name?: unknown;
  isLive?: unknown;
  is_live?: unknown;
  onlineCount?: unknown;
  liveCount?: unknown;
  count?: unknown;
}

function finiteCount(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.replace(/,/g, ''));
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  }
  if (value === null || value === undefined) return 0;
  if (typeof value === 'boolean') return value ? 1 : 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
}

/**
 * Compact live count formatter used by Home Shell city affordances.
 * Never appends the word "live" and never returns NaN / negative values.
 */
export function formatCompactLiveCount(count: number | string | null | undefined): string {
  const value = finiteCount(count);
  if (value < 1_000) return String(value);
  if (value < 1_000_000) {
    return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
}

export function isLiveCity(
  city: Pick<CityOption, 'isLive'> & { is_live?: boolean } | CityOptionInputLike | null | undefined
): boolean {
  if (!city || typeof city !== 'object') return false;
  return city.isLive === true || city.is_live === true;
}

export function getCityOnlineCount(
  city: CityOption | CityOptionInputLike | null | undefined,
  liveCounts?: Record<string, number> | null
): number {
  if (!city || typeof city !== 'object') return 0;
  const slug = typeof city.slug === 'string' ? city.slug : '';
  const candidates = [
    slug && liveCounts ? liveCounts[slug] : undefined,
    city.onlineCount,
    city.liveCount,
    city.count,
  ];
  for (const candidate of candidates) {
    if (candidate !== undefined && candidate !== null) {
      return finiteCount(candidate);
    }
  }
  return 0;
}

export function normalizeCityOption(input: CityOptionInputLike): CityOption {
  const slug = String(input.slug ?? '').trim().toLowerCase();
  const name =
    String(input.name ?? '').trim() ||
    (slug ? slug.replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase()) : '');
  const isLive = input.isLive === true || input.is_live === true;
  const option: CityOption = {
    slug,
    name,
    isLive,
  };
  const countCandidates = [input.onlineCount, input.liveCount, input.count];
  const firstCount = countCandidates.find(
    (candidate) => candidate !== undefined && candidate !== null
  );
  if (firstCount !== undefined) {
    option.onlineCount = finiteCount(firstCount);
  }
  return option;
}

/**
 * Merges the six pre-provisioned CityCircle cities with live cities returned
 * by the Supabase city directory, preserving locked order and applying counts.
 */
export function buildCityOptions(
  directoryCities: readonly (Partial<CityOption> & { is_live?: boolean })[] = [],
  liveCounts: Record<string, number> = {}
): CityOption[] {
  const options = new Map<string, CityOption>();
  for (const base of DEFAULT_CITY_OPTIONS) {
    options.set(base.slug, { ...base });
  }

  for (const raw of directoryCities ?? []) {
    if (!raw || typeof raw !== 'object') continue;
    const slug = String(raw.slug ?? '').trim().toLowerCase();
    if (!slug) continue;
    const live = raw.isLive === true || raw.is_live === true;
    const rawCount = raw.onlineCount ?? raw.liveCount ?? raw.count;
    const existing = options.get(slug);
    if (existing) {
      if (typeof raw.name === 'string' && raw.name.trim()) {
        existing.name = raw.name.trim();
      }
      if (live) existing.isLive = true;
      if (rawCount !== undefined) {
        existing.onlineCount = finiteCount(rawCount);
      }
      continue;
    }
    if (!live) continue;
    const added: CityOption = {
      slug,
      name: String(raw.name ?? '').trim() || slug,
      isLive: true,
    };
    if (rawCount !== undefined) {
      added.onlineCount = finiteCount(rawCount);
    }
    options.set(slug, added);
  }

  return Array.from(options.values()).map((city) => {
    const mappedCount =
      liveCounts && Object.prototype.hasOwnProperty.call(liveCounts, city.slug)
        ? liveCounts[city.slug]
        : undefined;
    const ownCount = city.onlineCount ?? city.liveCount ?? city.count;
    const resolvedCount =
      mappedCount !== undefined ? finiteCount(mappedCount) : finiteCount(ownCount);
    return {
      ...city,
      onlineCount: resolvedCount,
      liveCount: resolvedCount,
      count: resolvedCount,
    };
  });
}

export const mergeCityOptions = buildCityOptions;

export function getSidebarItems(cityName?: string | null): SidebarItem[] {
  const cleanCity = String(cityName ?? '').trim() || 'Hyderabad';
  return [
    { id: 'explore', label: `Explore ${cleanCity}` },
    { id: 'meetups', label: 'Meetups & Events' },
    { id: 'circles', label: 'Your Circles' },
    { id: 'top_voices', label: 'Top Voices' },
    { id: 'saved', label: 'Saved' },
    { id: 'drafts', label: 'Drafts' },
    { id: 'activity_history', label: 'Activity History' },
    { id: 'live_themes', label: 'Live Themes' },
    { id: 'verification', label: 'Verification (10K+)' },
    { id: 'invite_friends', label: 'Invite Friends' },
    { id: 'settings_privacy', label: 'Settings & Privacy' },
  ];
}

export function isSidebarActionId(value: unknown): value is SidebarActionId {
  return (
    typeof value === 'string' &&
    getSidebarItems('Hyderabad').some((item) => item.id === value)
  );
}

function resolveStorage(storage?: CityStorageLike | null): CityStorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Reads the stored active city slug without applying a default fallback.
 * Returns null on the server, when storage is unavailable, or when unset.
 */
export function readStoredActiveCitySlug(
  storage?: CityStorageLike | null
): string | null {
  const target = resolveStorage(storage);
  if (!target) return null;
  try {
    const stored = target.getItem(ACTIVE_CITY_STORAGE_KEY);
    const clean = stored?.trim().toLowerCase();
    return clean || null;
  } catch {
    return null;
  }
}

/**
 * SSR-safe active city preference reader. Returns Hyderabad when no preference
 * has been stored or when browser storage is unavailable.
 */
export function loadActiveCitySlug(
  storage?: CityStorageLike | null,
  fallback: string = DEFAULT_ACTIVE_CITY_SLUG
): string {
  return readStoredActiveCitySlug(storage) ?? fallback;
}

/**
 * SSR-safe active city preference writer. Returns false instead of throwing
 * when storage is unavailable or blocked.
 */
export function saveActiveCitySlug(
  slug: string,
  storage?: CityStorageLike | null
): boolean {
  const clean = String(slug ?? '').trim().toLowerCase();
  if (!clean) return false;
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    target.setItem(ACTIVE_CITY_STORAGE_KEY, clean);
    return true;
  } catch {
    return false;
  }
}

export function clearActiveCitySlug(storage?: CityStorageLike | null): boolean {
  const target = resolveStorage(storage);
  if (!target || typeof target.removeItem !== 'function') return false;
  try {
    target.removeItem(ACTIVE_CITY_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function getVerificationStatus(input: {
  followerCount?: number;
  isBlackTickVerified?: boolean;
}): {
  eligible: boolean;
  label: string;
  progress: number;
} {
  const rawCount = finiteCount(input.followerCount);
  const verified = input.isBlackTickVerified === true;
  const eligible = verified || rawCount >= VERIFICATION_FOLLOWER_THRESHOLD;
  const progress = Math.min(rawCount, VERIFICATION_FOLLOWER_THRESHOLD);
  const label = verified
    ? 'Verified'
    : eligible
      ? 'Eligible'
      : `${formatCompactLiveCount(progress)} / 10K`;
  return { eligible, label, progress };
}

export async function copyOrShareInviteLink(
  url: string = INVITE_FRIENDS_URL
): Promise<{ shared: boolean; copied: boolean; feedback: string }> {
  let copied = false;
  let shared = false;

  try {
    const clipboard =
      typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    if (clipboard && typeof clipboard.writeText === 'function') {
      await clipboard.writeText(url);
      copied = true;
    }
  } catch {
    copied = false;
  }

  if (!copied) {
    try {
      const share =
        typeof navigator !== 'undefined' ? navigator.share : undefined;
      if (typeof share === 'function') {
        await share.call(navigator, {
          title: 'CityCircle',
          text: 'Join me on CityCircle',
          url,
        });
        shared = true;
      }
    } catch {
      shared = false;
    }
  }

  if (!copied && !shared && typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const executed =
        typeof document.execCommand === 'function' &&
        document.execCommand('copy');
      document.body.removeChild(textarea);
      copied = Boolean(executed);
    } catch {
      copied = false;
    }
  }

  const ok = copied || shared;
  return {
    shared,
    copied,
    feedback: ok ? 'Invite link copied' : `Copy link: ${url}`,
  };
}
