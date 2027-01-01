import type { Circle, Post, PublicProfile } from '@/lib/types';

export type PostAudience = 'public' | 'both' | 'following';
export type TaggedPerson = Pick<PublicProfile, 'id' | 'username'>;
export type TaggedCircle = Pick<Circle, 'id' | 'name' | 'description'>;

export interface MediaAttachment {
  file: File;
  type: 'image' | 'video';
  durationSec?: number;
}

export interface ComposerState {
  audience: PostAudience;
  content: string;
  media: MediaAttachment[];
  voice: File | null;
  gif: string | null;
  people: TaggedPerson[];
  circle: TaggedCircle | null;
}

export interface ComposerSession {
  userId: string;
  city: string;
  preview: boolean;
  showMatureContent?: boolean;
}

export interface FeedPost extends Post {
  audience?: PostAudience;
  post_user_tags?: { tagged_user_id: string }[];
  tagged_circle_id?: string | null;
  tagged_circle?: TaggedCircle | null;
  payload: Post['payload'] & { voice_url?: string; gif_url?: string };
}
