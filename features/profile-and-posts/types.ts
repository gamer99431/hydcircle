import type { FeedPost } from '@/features/post-composer';
import type { PostMediaItem, PublicProfile } from '@/lib/types';

export type ProfileIdentity = Pick<PublicProfile, 'id' | 'username' | 'avatar_url' | 'avatar_icon' | 'bio' | 'is_private'> & {
  is_black_tick_verified?: boolean;
  verified_at?: string | null;
};

export interface ProfileHeaderData {
  profile: ProfileIdentity;
  postCount: number;
  followerCount: number;
  followingCount: number;
}

export type InlineMedia = PostMediaItem & { duration_sec?: number };
export interface ProfilePost extends FeedPost {
  pinned_at?: string | null;
  media_items?: InlineMedia[];
}

export interface EditPostPayload {
  content: string;
  hashtags: string[];
  mentions: string[];
}

export interface PostActions {
  currentUserId: string;
  isLocalPreview?: boolean;
  onPostUpdated?: (post: ProfilePost) => void;
  onPostDeleted?: (id: string) => void;
}

export interface ProfileStreamProps extends PostActions {
  author: ProfileIdentity;
  profilesById: Record<string, PublicProfile>;
  nowMs: number;
  onSelectPerson?: (id: string) => void;
  onSelectCircle: (id: string) => void;
}
