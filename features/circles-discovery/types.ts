import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Circle,
  CircleDiscussion,
  CircleMember,
} from '@/lib/types';

export type SignalType = 'view' | 'like' | 'search' | 'join';

export interface CircleInterestSignal {
  id?: string;
  user_id: string;
  city_slug: string;
  signal_type: SignalType;
  category?: string | null;
  keyword?: string | null;
  circle_id?: string | null;
  weight?: number;
  created_at: string;
}

export interface DiscoveryCircle extends Circle {
  is_mature?: boolean | null;
  is_18_plus?: boolean | null;
  is_18plus?: boolean | null;
  mature?: boolean | null;
  age_restricted?: boolean | null;
  avatar_url?: string | null;
  image_url?: string | null;
  is_pinned?: boolean | null;
  pinned_at?: string | null;
  last_activity_at?: string | null;
  joined_at?: string | null;
  isJoined?: boolean;
}

export type SuggestionReasonKind = 'interest' | 'popular' | 'recent';

export interface SuggestedCircle extends DiscoveryCircle {
  score: number;
  affinityScore: number;
  popularityScore: number;
  reason: string;
  reasonKind: SuggestionReasonKind;
  matchedCategories: string[];
  matchedKeywords: string[];
  isJoined: boolean;
}

export interface CirclesDiscoveryState {
  joinedCircles: DiscoveryCircle[];
  suggestedCircles: SuggestedCircle[];
  signals: CircleInterestSignal[];
  loading: boolean;
  error: string | null;
  mutationError: string | null;
  searchOpen: boolean;
  searchQuery: string;
  sanitizedSearchQuery: string;
  searchResults: DiscoveryCircle[];
  searchLoading: boolean;
  searchError: string | null;
  pendingCircleIds: string[];
}

export interface DiscoveryViewerProfile {
  show_mature_content?: boolean | null;
  showMatureContent?: boolean | null;
}

export interface RankSuggestedCirclesOptions {
  activeCity?: string;
  cityName?: string;
  currentUserId?: string;
  joinedCircleIds?: ReadonlySet<string> | readonly string[];
  joinedIds?: ReadonlySet<string> | readonly string[];
  circleMembers?: readonly CircleMember[];
  signals?: readonly CircleInterestSignal[];
  showMatureContent?: boolean;
  viewer?: DiscoveryViewerProfile | null;
  nowMs?: number;
  halfLifeDays?: number;
  limit?: number;
}

export interface JoinedCirclesOptions {
  activeCity?: string;
  currentUserId?: string;
  discussions?: readonly CircleDiscussion[];
  showMatureContent?: boolean;
  viewer?: DiscoveryViewerProfile | null;
  pinnedCircleIds?: ReadonlySet<string> | readonly string[];
  nowMs?: number;
}

export interface CircleSearchSnapshotOptions {
  activeCity?: string;
  currentUserId?: string;
  showMatureContent?: boolean;
  viewer?: DiscoveryViewerProfile | null;
  limit?: number;
}

export interface CirclesDiscoverySnapshotOptions
  extends RankSuggestedCirclesOptions,
    JoinedCirclesOptions {
  circles?: readonly DiscoveryCircle[];
  circleMembers?: readonly CircleMember[];
  discussions?: readonly CircleDiscussion[];
  signals?: readonly CircleInterestSignal[];
}

export interface CirclesDiscoveryServiceOptions
  extends CirclesDiscoverySnapshotOptions {
  isLocalPreview?: boolean;
  client?: SupabaseClient;
  signal?: AbortSignal;
  storage?: InterestSignalStorageLike;
}

export type CircleSearchRunner = (
  query: string,
  options: CirclesDiscoveryServiceOptions
) => Promise<DiscoveryCircle[]>;

export interface ToggleCircleMembershipInput {
  circleId: string;
  userId: string;
  join?: boolean;
  nextJoined?: boolean;
  isLocalPreview?: boolean;
  client?: SupabaseClient;
  signal?: AbortSignal;
}

export interface ToggleCircleMembershipResult {
  joined: boolean;
  member?: CircleMember;
}

export type CircleMembershipRunner = (
  input: ToggleCircleMembershipInput
) => Promise<ToggleCircleMembershipResult>;

export interface InterestSignalStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface RecordCircleInterestSignalInput {
  user_id?: string | null;
  userId?: string | null;
  city_slug?: string | null;
  citySlug?: string | null;
  signal_type?: SignalType;
  signalType?: SignalType;
  category?: string | null;
  keyword?: string | null;
  circle_id?: string | null;
  circleId?: string | null;
  weight?: number;
  created_at?: string;
  createdAt?: string;
}

export interface RecordCircleInterestSignalOptions {
  isLocalPreview?: boolean;
  client?: SupabaseClient;
  storage?: InterestSignalStorageLike;
  isAuthenticated?: boolean;
  isOnline?: boolean;
}

export interface UseCirclesDiscoveryOptions
  extends CirclesDiscoveryServiceOptions {
  autoLoad?: boolean;
  search?: CircleSearchRunner;
  toggleMembership?: CircleMembershipRunner;
  onOpenCircle?: (circle: DiscoveryCircle) => void;
  onJoinedCircle?: (circle: DiscoveryCircle, member: CircleMember) => void;
  onLeftCircle?: (circleId: string, userId: string) => void;
  onNotify?: (
    message: string,
    tone?: 'success' | 'error' | 'info'
  ) => void;
}

export interface CirclesDiscoveryScreenProps
  extends UseCirclesDiscoveryOptions {
  onCreateCircle?: () => void;
  onOpenCircle: (circle: DiscoveryCircle) => void;
  onRequestPrivateJoin?: (circle: DiscoveryCircle) => void;
}
