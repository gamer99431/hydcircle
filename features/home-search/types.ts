import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Circle,
  CircleMember,
  Follow,
  PublicProfile,
} from '@/lib/types';

export type SearchableProfile = PublicProfile & {
  full_name?: string | null;
  display_name?: string | null;
  follower_count?: number | string | null;
  followers_count?: number | string | null;
  is_black_tick_verified?: boolean | null;
};

export type SearchableCircle = Circle & {
  is_mature?: boolean | null;
  is_18_plus?: boolean | null;
  is_18plus?: boolean | null;
  mature?: boolean | null;
  age_restricted?: boolean | null;
  avatar_url?: string | null;
  image_url?: string | null;
};

export interface SearchViewerProfile {
  show_mature_content?: boolean | null;
  showMatureContent?: boolean | null;
}

export interface SearchUserResult {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarIcon: string;
  followerCount: number;
  isBlackTickVerified: boolean;
  isPrivate?: boolean;
}

export interface SearchCircleResult {
  id: string;
  name: string;
  slug: string;
  description: string;
  citySlug: string;
  category?: string;
  memberCount: number;
  visibility: 'public' | 'private';
  isJoined: boolean;
  isMature: boolean;
  avatarUrl: string | null;
  monogram: string;
}

export interface HomeSearchResults {
  users: SearchUserResult[];
  circles: SearchCircleResult[];
}

export interface HomeSearchSourceOptions {
  activeCity?: string;
  currentUserId?: string;
  blockedIds?: ReadonlySet<string>;
  profiles?: readonly SearchableProfile[];
  circles?: readonly SearchableCircle[];
  circleMembers?: readonly CircleMember[];
  follows?: readonly Follow[];
  showMatureContent?: boolean;
  viewer?: SearchViewerProfile | null;
  limitPerSection?: number;
}

export interface HomeSearchSnapshotOptions extends HomeSearchSourceOptions {
  query: string;
}

export interface HomeSearchServiceOptions extends HomeSearchSourceOptions {
  isLocalPreview?: boolean;
  client?: SupabaseClient;
  signal?: AbortSignal;
}

export type HomeSearchRunner = (
  query: string,
  options: HomeSearchServiceOptions
) => Promise<HomeSearchResults>;

export interface UseHomeSearchOptions extends HomeSearchServiceOptions {
  open?: boolean;
  initialQuery?: string;
  search?: HomeSearchRunner;
  onSelectUser?: (user: SearchUserResult) => void;
  onSelectCircle?: (circle: SearchCircleResult) => void;
}

export interface HomeSearchOverlayProps extends HomeSearchServiceOptions {
  open?: boolean;
  initialQuery?: string;
  search?: HomeSearchRunner;
  onClose: () => void;
  onSelectUser: (user: SearchUserResult) => void;
  onSelectCircle: (circle: SearchCircleResult) => void;
}

export interface SearchStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
