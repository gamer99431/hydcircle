export type PresenceStatus = 'online' | 'away' | 'offline';
export type AccountPrivacy = 'public' | 'private';
export type DmPolicy = 'requests' | 'everyone';
export type PostVisibility = 'public' | 'private';
export type ThemePaletteId = 'violet' | 'coral' | 'gold' | 'mint';
export type ColorMode = 'light' | 'dark';
export type UserRole = 'founder' | 'co_founder' | 'admin' | 'member';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';
export type AuthProvider = 'email' | 'phone' | 'google' | 'facebook' | 'instagram';

export interface ProfileSocials {
  instagram?: string;
  linkedin?: string;
  reddit?: string;
  facebook?: string;
  looking_for?: string[];
}

export interface Profile {
  id: string;
  full_name: string;
  username: string;
  dob?: string | null;
  gender?: string | null;
  avatar_emoji: string;
  avatar_url?: string | null;
  bio: string;
  status_today: string;
  presence: PresenceStatus;
  account_privacy: AccountPrivacy;
  dm_policy: DmPolicy;
  interests: string[];
  socials: ProfileSocials;
  role?: UserRole;
  is_suspended?: boolean;
  suspended_reason?: string | null;
  suspended_at?: string | null;
  phone?: string | null;
  auth_provider?: AuthProvider;
  instagram_id?: string | null;
  profile_completed?: boolean;
  created_at: string;
}

export interface Channel {
  id: string;
  slug: string;
  interest: string;
  description: string;
  created_by: string | null;
  created_at: string;
}

export interface Friendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted';
  created_at: string;
}

export interface GifItem {
  id: string;
  title: string;
  emoji: string;
  bg: string;
  subtitle?: string;
  url?: string;
}

export type PostAttachment =
  | { type: 'image'; name: string; url: string }
  | { type: 'video'; name: string; url: string }
  | { type: 'audio'; name: string; url: string; durationSec?: number }
  | { type: 'gif'; gif: GifItem }
  | { type: 'file'; name: string; sizeLabel: string; url?: string }
  | { type: 'folder'; name: string; files: { name: string; sizeLabel: string }[] }
  | {
      type: 'job_referral';
      role: string;
      company: string;
      mode: string;
      experience?: string;
    }
  | {
      type: 'gaming_lfg';
      game: string;
      rankMode: string;
      maxSlots: number;
      members: string[]; // user ids
    }
  | {
      type: 'food_rating';
      spot: string;
      dish: string;
      rating: number;
      priceRange: string;
    }
  | {
      type: 'meetup_rsvp';
      title: string;
      when: string;
      venue: string;
      attendees: string[]; // user ids
    }
  | {
      type: 'poll';
      question: string;
      options: { id: string; text: string; votes: string[] }[];
    };

export interface Post {
  id: string;
  author_id: string;
  content: string;
  interest: string;
  visibility: PostVisibility;
  channel_id: string | null;
  pinned: boolean;
  edited: boolean;
  attachments: PostAttachment[];
  created_at: string;
}

export interface Comment {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  gif: GifItem | null;
  edited: boolean;
  created_at: string;
}

export interface MessageAttachment {
  type: 'image' | 'video' | 'audio' | 'file';
  name: string;
  url: string;
  sizeLabel?: string;
  durationSec?: number;
}

export interface DirectMessage {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  attachment: MessageAttachment | null;
  is_request: boolean;
  status: 'accepted' | 'pending' | 'declined';
  created_at: string;
}

export type MomentMediaType = 'image' | 'video' | '';

export interface Moment {
  id: string;
  author_id: string;
  caption: string;
  emoji: string;
  bg_gradient: string;
  image_url?: string | null;
  media_url?: string | null;
  media_type?: MomentMediaType;
  created_at: string;
}

export interface BlockRecord {
  blocker_id: string;
  blocked_id: string;
  created_at?: string;
}

export interface Report {
  id: string;
  reporter_id: string;
  post_id: string;
  reason: string;
  status: ReportStatus;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  resolution_note?: string | null;
  created_at: string;
}

export interface AdminAuditLog {
  id: string;
  actor_id: string;
  actor_role: UserRole;
  action: string;
  target_type: 'profile' | 'post' | 'comment' | 'moment' | 'channel' | 'report' | string;
  target_id: string;
  details: Record<string, unknown>;
  created_at: string;
}

export type ActiveTab =
  | 'public'
  | 'private'
  | 'channels'
  | 'people'
  | 'messages'
  | 'profile';
