import { DEFAULT_CITY } from './constants';
import { isEffectivelyOnline, type PresenceDerivationInput } from './presence';

export function joinedCities(profile?: { active_city?: string | null; joined_cities?: string[] | null } | null): string[] {
  const active = profile?.active_city || DEFAULT_CITY;
  return [...new Set([...(profile?.joined_cities ?? []), active].filter(Boolean))];
}

export function inCity(row: { city_slug?: string | null }, city: string): boolean {
  return (row.city_slug || DEFAULT_CITY) === city;
}

export function inFeed(
  row: {
    city_slug?: string | null;
    visibility?: 'public' | 'private' | 'followers' | null;
  },
  tab: 'public' | 'private' | 'followers',
  city: string
): boolean {
  const rawVis = row.visibility ?? 'public';
  const matchesTab =
    tab === 'followers'
      ? rawVis === 'followers' || rawVis === 'private'
      : rawVis === tab;
  return matchesTab && (tab !== 'public' || inCity(row, city));
}

export interface PresenceProfileLike extends PresenceDerivationInput {
  id: string;
  active_city?: string | null;
  joined_cities?: string[] | null;
}

/**
 * Computes the live count of online/active users scoped to `city` (`city_slug`).
 * Respects `manual_offline`, `< 90s` online heartbeat window, and blocks/suspensions.
 * Always returns a finite integer >= 0 (never NaN).
 */
export function countCityOnlineUsers(input: {
  profilesById: Record<string, PresenceProfileLike>;
  currentProfile?: PresenceProfileLike | null;
  city: string;
  blockedIds?: ReadonlySet<string>;
  nowMs?: number;
}): number {
  const targetCity = (input.city || DEFAULT_CITY).trim() || DEFAULT_CITY;
  const blocked = input.blockedIds;
  const onlineIds = new Set<string>();

  const belongsToCity = (p: PresenceProfileLike): boolean =>
    p.active_city === targetCity || joinedCities(p).includes(targetCity);

  for (const p of Object.values(input.profilesById || {})) {
    if (!p || typeof p.id !== 'string') continue;
    if (blocked?.has(p.id) || p.is_suspended) continue;
    if (belongsToCity(p) && isEffectivelyOnline(p, input.nowMs)) {
      onlineIds.add(p.id);
    }
  }

  const me = input.currentProfile;
  if (me && typeof me.id === 'string') {
    if (belongsToCity(me) && isEffectivelyOnline(me, input.nowMs)) {
      onlineIds.add(me.id);
    } else {
      onlineIds.delete(me.id);
    }
  }

  return Number.isFinite(onlineIds.size) ? Math.max(0, onlineIds.size) : 0;
}

export interface StoryFeedItemLike {
  id: string;
  author_id: string;
  city_slug?: string | null;
  visibility?: 'public' | 'followers' | 'private' | null;
  expires_at: string;
  created_at: string;
}

/**
 * Filters 24h stories strictly by tab audience:
 * - `'public'` (`For You` tab): active city public stories (respecting private profiles & blocks).
 * - `'followers'` (`Following` tab): followers-only stories authored by self or accepted followings (not blocked).
 */
export function filterStoriesForFeed<T extends StoryFeedItemLike>(input: {
  stories: readonly T[];
  tabVisibility: 'public' | 'followers';
  activeCity: string;
  currentUserId: string;
  acceptedFollowingIds?: ReadonlySet<string>;
  profilesById?: Record<string, { is_private?: boolean | null }>;
  blockedIds?: ReadonlySet<string>;
  nowMs: number;
}): T[] {
  const {
    stories,
    tabVisibility,
    activeCity,
    currentUserId,
    acceptedFollowingIds,
    profilesById,
    blockedIds,
    nowMs,
  } = input;

  return stories
    .filter((story) => {
      if (!inFeed(story, tabVisibility, activeCity)) return false;
      if (blockedIds?.has(story.author_id)) return false;

      const authorIsPrivate = Boolean(profilesById?.[story.author_id]?.is_private);
      if (
        story.author_id !== currentUserId &&
        (tabVisibility === 'followers' || authorIsPrivate) &&
        !acceptedFollowingIds?.has(story.author_id)
      ) {
        return false;
      }

      const exp = Date.parse(story.expires_at);
      return Number.isNaN(exp) ? true : exp > nowMs;
    })
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
}
