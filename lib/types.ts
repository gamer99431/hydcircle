export type PaletteId = 'mono' | 'violet' | 'coral' | 'gold' | 'mint';
export type ThemeMode = 'light' | 'dark';

export type UserRole = 'founder' | 'co_founder' | 'admin' | 'member';
export type AuthProvider =
  | 'email'
  | 'phone'
  | 'google'
  | 'facebook'
  | 'instagram';

export type PresenceStatus = 'online' | 'away' | 'offline';
export type DmPolicy = 'request' | 'everyone';
export type PostVisibility = 'public' | 'private';
export type StoryVisibility = 'public' | 'followers';
export type PostAudience = PostVisibility | 'both';

export interface City {
  slug: string;
  name: string;
  is_live: boolean;
  sort_order: number;
}

export type PostType =
  | 'text'
  | 'image'
  | 'video'
  | 'voice'
  | 'gif'
  | 'poll'
  | 'meetup'
  | 'referral'
  | 'lfg'
  | 'food'
  | 'file';

export interface SocialLinks {
  instagram?: string;
  linkedin?: string;
  reddit?: string;
  facebook?: string;
  looking_for?: string[];
}

export interface PublicProfile {
  active_city?: string;
  joined_cities?: string[];
  id: string;
  username: string;
  avatar_url: string | null;
  avatar_icon: string;
  bio: string;
  interests: string[];
  socials: SocialLinks;
  is_private: boolean;
  dm_policy: DmPolicy;
  presence: PresenceStatus;
  presence_state?: PresenceStatus;
  manual_offline?: boolean;
  show_mature_content?: boolean;
  blur_mature_media?: boolean;
  mature_age_confirmed_at?: string | null;
  status_text: string;
  role: UserRole;
  is_suspended: boolean;
  profile_completed: boolean;
  last_seen_at: string;
  created_at: string;
}

export interface Profile extends PublicProfile {
  full_name: string;
  email: string | null;
  dob: string | null;
  gender: string;
  phone: string | null;
  instagram_id: string | null;
  auth_provider: AuthProvider;
  suspended_reason: string;
  suspended_at: string | null;
  updated_at: string;
}

export interface PostPayload {
  // Poll
  question?: string;
  options?: string[];
  // Meetup
  title?: string;
  when?: string;
  venue?: string;
  // Job Referral
  role_title?: string;
  company?: string;
  work_mode?: string;
  experience?: string;
  // Gaming LFG
  game?: string;
  rank_mode?: string;
  max_slots?: number;
  squad_user_ids?: string[];
  // Food Spot Rating
  spot_name?: string;
  dish_name?: string;
  rating?: number;
  price_tier?: string;
  // File / Folder / GIF / Voice metadata
  file_name?: string;
  file_size_bytes?: number;
  duration_sec?: number;
  gif_label?: string;
  folder_files?: { name: string; size_label: string }[];
}

export type PostMediaAspect = '9:16' | '1:1';

export interface PostMediaItem {
  url: string;
  type: 'image' | 'video';
  aspect?: PostMediaAspect;
  mime_type?: string;
  duration_sec?: number;
}

export interface Post {
  city_slug?: string;
  id: string;
  author_id: string;
  visibility: PostVisibility;
  post_type: PostType;
  content: string;
  media_url: string | null;
  media_type: string | null;
  media_items?: PostMediaItem[];
  payload: PostPayload;
  hashtags: string[];
  mentions: string[];
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface PostLike {
  post_id: string;
  user_id: string;
  created_at: string;
}

export interface PollVote {
  post_id: string;
  user_id: string;
  option_index: number;
  created_at: string;
}

export interface MeetupRsvp {
  post_id: string;
  user_id: string;
  status: 'going' | 'interested';
  created_at: string;
}

export interface Comment {
  id: string;
  post_id: string;
  parent_comment_id: string | null;
  author_id: string;
  content: string;
  gif_url: string | null;
  created_at: string;
  updated_at: string;
  comment_reactions?: CommentReaction[];
}

export interface CommentReaction {
  user_id: string;
  emoji: string;
}

export interface Story {
  city_slug?: string;
  id: string;
  author_id: string;
  visibility?: StoryVisibility | 'private';
  caption: string;
  media_url: string;
  media_type: 'image' | 'video';
  duration_sec: number;
  expires_at: string;
  created_at: string;
}

export type CircleCategory =
  | 'Bike Rides'
  | 'Events'
  | 'Parties'
  | 'Companies & Jobs'
  | 'Sports'
  | 'Food & Chai'
  | 'Technology & AI'
  | 'Startups & Founders'
  | 'Motorcycles & Rides'
  | 'Fitness & Running'
  | 'Gaming & Esports'
  | 'Music & Concerts'
  | 'Movies & Cinema'
  | 'Anime & Manga'
  | 'Photography & Film'
  | 'Art & Design'
  | 'Books & Writing'
  | 'Travel & Weekend Trips'
  | 'Sports & Cricket'
  | 'Campus & Students'
  | 'Career & Jobs'
  | 'Finance & Investing'
  | 'Pets & Animals'
  | 'Nightlife & Social'
  | 'Fashion & Streetwear'
  | 'Wellness & Mindfulness'
  | 'DIY & Cars'
  | 'Comedy & Memes'
  | 'Neighborhood & Local';

export type CircleVisibility = 'public' | 'private';

export type CircleMemberRole = 'admin' | 'member';

export type CircleJoinRequestStatus = 'pending' | 'approved' | 'declined';

export interface Circle {
  id: string;
  city_slug: string;
  name: string;
  slug: string;
  category: CircleCategory;
  categories?: string[] | null;
  description: string;
  is_mature?: boolean | null;
  visibility: CircleVisibility;
  join_question: string;
  member_count: number;
  created_by: string | null;
  created_at: string;
  updated_at?: string;
}

export interface CircleMember {
  circle_id: string;
  user_id: string;
  role: CircleMemberRole;
  joined_at: string;
}

export interface CircleAdmin {
  id: string;
  circle_id: string;
  user_id: string;
  granted_by: string | null;
  created_at: string;
}

export interface CircleJoinRequest {
  id: string;
  circle_id: string;
  user_id: string;
  answer: string;
  status: CircleJoinRequestStatus;
  created_at: string;
  reviewed_at: string | null;
}

export interface CircleDiscussion {
  id: string;
  circle_id: string;
  parent_id: string | null;
  user_id: string;
  content: string | null;
  gif_url: string | null;
  created_at: string;
}

export interface StoryLike {
  story_id: string;
  user_id: string;
  created_at: string;
}

export type NotificationKind =
  | 'circle_join_request'
  | 'circle_join_approved'
  | 'circle_join_declined'
  | 'post_like'
  | 'post_comment'
  | 'comment_reply'
  | 'comment_like'
  | 'follow_request'
  | 'follow_accepted'
  | 'story_like'
  | 'story_reply';

export interface AppNotification {
  id: string;
  recipient_id: string;
  actor_id: string | null;
  kind: NotificationKind;
  circle_id: string | null;
  post_id?: string | null;
  comment_id?: string | null;
  story_id?: string | null;
  message: string;
  read_at: string | null;
  created_at: string;
}

export interface Channel {
  city_slug?: string;
  id: string;
  slug: string;
  name: string;
  description: string;
  topic: string;
  created_by: string | null;
  created_at: string;
}

export type FollowStatus = 'pending' | 'accepted';

export interface Follow {
  id: string;
  follower_id: string;
  following_id: string;
  status: FollowStatus;
  created_at: string;
  updated_at: string;
}

export interface ProfileCounts {
  posts_count: number;
  followers_count: number;
  following_count: number;
}

export interface Friendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
  updated_at: string;
}

export interface Block {
  blocker_id: string;
  blocked_id: string;
  created_at: string;
}

export interface Message {
  id: string;
  sender_id: string;
  recipient_id: string;
  content: string;
  media_url: string | null;
  media_type: string | null;
  is_request: boolean;
  read_at: string | null;
  created_at: string;
}

export type ReportTargetType = 'post' | 'comment' | 'story' | 'user';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';

export interface Report {
  id: string;
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason: string;
  status: ReportStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  resolution_note: string;
  created_at: string;
}

export interface AdminAuditLog {
  id: string;
  actor_id: string;
  action: string;
  target_type: string;
  target_id: string;
  details: Record<string, unknown>;
  created_at: string;
}
