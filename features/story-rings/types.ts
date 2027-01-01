export const STORY_VIEWS_STORAGE_KEY = 'citycircle_story_views_v1';

export const UNSEEN_RING_GRADIENT =
  'linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)';

export const SEEN_RING_DARK = '#3f3f46';
export const SEEN_RING_LIGHT = '#d4d4d8';
export const RING_GAP_DARK = '#000000';
export const RING_GAP_LIGHT = '#ffffff';

export type StoryRingState = 'unseen' | 'seen' | 'empty';

export interface StoryAuthorProfileLike {
  username?: string | null;
  avatar_url?: string | null;
  avatar_icon?: string | null;
  avatarUrl?: string | null;
  avatarIcon?: string | null;
}

export interface StoryItem {
  id: string;
  author_id: string;
  created_at: string;
  expires_at?: string;
  city_slug?: string;
  visibility?: 'public' | 'followers' | 'private';
  media_url?: string;
  media_type?: 'image' | 'video';
  caption?: string;
  duration_sec?: number;
  author_username?: string | null;
  author_avatar_url?: string | null;
  author_avatar_icon?: string | null;
}

export interface StoryRingUser<TStory extends StoryItem = StoryItem> {
  authorId: string;
  username: string;
  displayLabel: string;
  avatarUrl: string | null;
  avatarIcon: string;
  isCurrentUser: boolean;
  stories: TStory[];
  storyIds: string[];
  totalCount: number;
  unseenCount: number;
  hasActiveStories: boolean;
  hasUnseen: boolean;
  firstUnseenIndex: number;
  ringState: StoryRingState;
  latestCreatedAt: string;
  latestTimestampMs: number;
}

export interface StoryViewRecord {
  id?: string;
  story_id: string;
  viewer_id: string;
  viewed_at: string;
}

export interface StoryViewsStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}
