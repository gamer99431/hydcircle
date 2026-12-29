import { joinedCities, inCity } from './cities';
import { DEFAULT_CITY } from './constants';
import type { Channel, Post, PresenceStatus, PublicProfile } from './types';

export type GlobalSearchMode = 'empty' | 'users' | 'communities' | 'unprefixed';

export interface ParsedGlobalSearch {
  mode: GlobalSearchMode;
  prefix: '@' | '#' | null;
  term: string;
  raw: string;
}

/**
 * Strict `@` (Users) vs `#` (Communities) prefix parser for Dedicated Global Search.
 */
export function parseGlobalSearchQuery(rawQuery: string): ParsedGlobalSearch {
  const raw = rawQuery ?? '';
  const trimmed = raw.trim();
  if (!trimmed) {
    return { mode: 'empty', prefix: null, term: '', raw };
  }

  if (trimmed.startsWith('@')) {
    return {
      mode: 'users',
      prefix: '@',
      term: trimmed.slice(1).trim().toLowerCase(),
      raw,
    };
  }

  if (trimmed.startsWith('#')) {
    return {
      mode: 'communities',
      prefix: '#',
      term: trimmed.slice(1).trim().toLowerCase().replace(/^#+/, ''),
      raw,
    };
  }

  return {
    mode: 'unprefixed',
    prefix: null,
    term: trimmed.toLowerCase(),
    raw,
  };
}

/**
 * Applies or switches the `@` or `#` prefix while preserving any typed search term.
 */
export function applyGlobalSearchPrefix(
  rawQuery: string,
  nextPrefix: '@' | '#'
): string {
  const trimmed = (rawQuery ?? '').trim();
  if (!trimmed) return nextPrefix;
  const bare = trimmed.replace(/^[@#]+\s*/, '');
  return `${nextPrefix}${bare}`;
}

const PRESENCE_RANK: Record<PresenceStatus, number> = {
  online: 0,
  away: 1,
  offline: 2,
};

export function searchUsersForPrefix(input: {
  term: string;
  profilesById: Record<string, PublicProfile>;
  currentUserId: string;
  activeCity?: string;
  blockedIds?: ReadonlySet<string>;
}): PublicProfile[] {
  const city = input.activeCity || DEFAULT_CITY;
  const cleanTerm = input.term.trim().toLowerCase().replace(/^@+/, '');

  return Object.values(input.profilesById || {})
    .filter((profile) => {
      if (!profile || profile.id === input.currentUserId) return false;
      if (profile.is_suspended || input.blockedIds?.has(profile.id)) return false;
      if (!cleanTerm) return true;
      return (
        profile.username.toLowerCase().includes(cleanTerm) ||
        profile.bio.toLowerCase().includes(cleanTerm) ||
        profile.status_text.toLowerCase().includes(cleanTerm)
      );
    })
    .sort((a, b) => {
      const aExact = cleanTerm && a.username.toLowerCase() === cleanTerm ? 0 : 1;
      const bExact = cleanTerm && b.username.toLowerCase() === cleanTerm ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;

      const aStarts =
        cleanTerm && a.username.toLowerCase().startsWith(cleanTerm) ? 0 : 1;
      const bStarts =
        cleanTerm && b.username.toLowerCase().startsWith(cleanTerm) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;

      const aInCity = joinedCities(a).includes(city) ? 0 : 1;
      const bInCity = joinedCities(b).includes(city) ? 0 : 1;
      if (aInCity !== bInCity) return aInCity - bInCity;

      const rankDiff =
        (PRESENCE_RANK[a.presence] ?? 2) - (PRESENCE_RANK[b.presence] ?? 2);
      if (rankDiff !== 0) return rankDiff;

      return a.username.localeCompare(b.username);
    });
}

export interface CommunitySearchResult {
  slug: string;
  name: string;
  description: string;
  topic: string;
  postCount: number;
}

export function searchCommunitiesForPrefix(input: {
  term: string;
  channels: readonly Channel[];
  posts: readonly Post[];
  activeCity?: string;
  blockedIds?: ReadonlySet<string>;
}): CommunitySearchResult[] {
  const city = input.activeCity || DEFAULT_CITY;
  const cleanTerm = input.term.trim().toLowerCase().replace(/^#+/, '');

  const countsBySlug = new Map<string, number>();
  for (const post of input.posts || []) {
    if (post.visibility !== 'public') continue;
    if (!inCity(post, city)) continue;
    if (input.blockedIds?.has(post.author_id)) continue;
    for (const rawTag of post.hashtags || []) {
      const slug = rawTag.trim().toLowerCase().replace(/^#+/, '');
      if (!slug) continue;
      countsBySlug.set(slug, (countsBySlug.get(slug) ?? 0) + 1);
    }
  }

  const bySlug = new Map<string, CommunitySearchResult>();
  for (const channel of input.channels || []) {
    if (!inCity(channel, city)) continue;
    const slug = channel.slug.trim().toLowerCase().replace(/^#+/, '');
    if (!slug) continue;
    bySlug.set(slug, {
      slug,
      name: channel.name || `#${slug}`,
      description: channel.description || '',
      topic: channel.topic || 'general',
      postCount: countsBySlug.get(slug) ?? 0,
    });
  }

  for (const [slug, postCount] of countsBySlug.entries()) {
    if (!bySlug.has(slug)) {
      bySlug.set(slug, {
        slug,
        name: `#${slug}`,
        description: `Community posts tagged #${slug}`,
        topic: 'community',
        postCount,
      });
    }
  }

  return Array.from(bySlug.values())
    .filter((item) => {
      if (!cleanTerm) return true;
      return (
        item.slug.includes(cleanTerm) ||
        item.name.toLowerCase().includes(cleanTerm) ||
        item.description.toLowerCase().includes(cleanTerm) ||
        item.topic.toLowerCase().includes(cleanTerm)
      );
    })
    .sort((a, b) => {
      const aExact = cleanTerm && a.slug === cleanTerm ? 0 : 1;
      const bExact = cleanTerm && b.slug === cleanTerm ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;

      const aStarts = cleanTerm && a.slug.startsWith(cleanTerm) ? 0 : 1;
      const bStarts = cleanTerm && b.slug.startsWith(cleanTerm) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;

      if (b.postCount !== a.postCount) return b.postCount - a.postCount;
      return a.slug.localeCompare(b.slug);
    });
}
