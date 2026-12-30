import type { User } from '@supabase/supabase-js';
import {
  DEFAULT_MALE_AVATAR_CONFIG,
  getAvatarStudioUrl,
} from './avatar-studio';
import { STARTER_GIFS } from './feed-utils';
import { DEFAULT_CITY } from './constants';
import type {
  AppNotification,
  Circle,
  CircleAdmin,
  CircleDiscussion,
  CircleJoinRequest,
  CircleMember,
  Comment,
  Follow,
  Friendship,
  Message,
  Post,
  Profile,
  PublicProfile,
  Story,
  StoryLike,
} from './types';

export function isPreviewShellAllowed(
  hostname: string,
  search: string,
  options?: {
    nodeEnv?: string;
    allowPreviewFlag?: string;
  }
): boolean {
  const nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV;
  const allowFlag =
    options?.allowPreviewFlag ?? process.env.NEXT_PUBLIC_ALLOW_PREVIEW_SHELL;

  const allowedInEnv = nodeEnv !== 'production' || allowFlag === 'true';
  if (!allowedInEnv) return false;

  const isLocalHost = hostname === '127.0.0.1' || hostname === 'localhost';
  if (!isLocalHost) return false;

  return new URLSearchParams(search).get('preview_shell') === '1';
}

export const LOCAL_PREVIEW_USER = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'preview@citycircle.local',
} as User;

export const LOCAL_PREVIEW_PROFILE: Profile = {
  id: '00000000-0000-0000-0000-000000000001',
  username: 'luffyxroy',
  full_name: 'Roy',
  email: 'preview@citycircle.local',
  dob: '2000-01-01',
  gender: 'Prefer not to say',
  phone: null,
  instagram_id: null,
  auth_provider: 'email',
  avatar_url: getAvatarStudioUrl(DEFAULT_MALE_AVATAR_CONFIG),
  avatar_icon: '💻',
  bio: 'Building CityCircle for Hyderabad builders, foodies & gamers',
  interests: ['ai', 'tech', 'food', 'gaming'],
  socials: {},
  is_private: false,
  dm_policy: 'request',
  presence: 'online',
  presence_state: 'online',
  manual_offline: false,
  status_text: 'Shipping CityCircle 🚀',
  role: 'founder',
  is_suspended: false,
  suspended_reason: '',
  suspended_at: null,
  profile_completed: true,
  last_seen_at: '2026-12-26T12:00:00.000Z',
  created_at: '2026-12-26T12:00:00.000Z',
  updated_at: '2026-12-26T12:00:00.000Z',
};

export const LOCAL_PREVIEW_PEERS: PublicProfile[] = [
  {
    id: '00000000-0000-0000-0000-000000000002',
    username: 'ananya_ai',
    avatar_url: '/avatars/anime/female-techie.jpg',
    avatar_icon: '🤖',
    bio: 'LLM engineer & specialty coffee explorer in Hyderabad',
    interests: ['ai', 'tech', 'cafes'],
    socials: { instagram: 'ananya_builds' },
    is_private: false,
    dm_policy: 'request',
    presence: 'online',
    presence_state: 'online',
    manual_offline: false,
    status_text: 'Irani chai & demo jam @ 6 PM ☕',
    role: 'admin',
    is_suspended: false,
    profile_completed: true,
    last_seen_at: '2026-12-26T12:00:00.000Z',
    created_at: '2026-12-26T10:00:00.000Z',
  },
  {
    id: '00000000-0000-0000-0000-000000000003',
    username: 'karthik_dev',
    avatar_url: '/avatars/anime/male-gamer.jpg',
    avatar_icon: '🎮',
    bio: 'Backend systems, late-night dum biryani & Valorant',
    interests: ['food', 'gaming', 'tech'],
    socials: { reddit: 'karthik_hyd' },
    is_private: false,
    dm_policy: 'everyone',
    presence: 'away',
    presence_state: 'away',
    manual_offline: false,
    status_text: 'Valorant 5-stack tonight 🎮',
    role: 'member',
    is_suspended: false,
    profile_completed: true,
    last_seen_at: '2026-12-26T11:30:00.000Z',
    created_at: '2026-12-26T09:30:00.000Z',
  },
  {
    id: '00000000-0000-0000-0000-000000000004',
    username: 'meera_ux',
    avatar_url: '/avatars/anime/female-creator.jpg',
    avatar_icon: '🦉',
    bio: 'Design systems & private film photography circle',
    interests: ['arts', 'cafes', 'ai'],
    socials: { instagram: 'meera_frames' },
    is_private: true,
    dm_policy: 'request',
    presence: 'online',
    presence_state: 'online',
    manual_offline: false,
    status_text: 'Editing weekend film roll 🎞️',
    role: 'member',
    is_suspended: false,
    profile_completed: true,
    last_seen_at: '2026-12-26T11:50:00.000Z',
    created_at: '2026-12-26T09:15:00.000Z',
  },
];

export const LOCAL_PREVIEW_POSTS: Post[] = [
  {
    id: 'local-seed-post-photo-single',
    city_slug: DEFAULT_CITY,
    author_id: '00000000-0000-0000-0000-000000000001',
    visibility: 'public',
    post_type: 'image',
    content:
      'Golden hour rooftop session with the Hyderabad builders circle #hyd-builders',
    media_url: '/landing/hero-rooftop.png',
    media_type: 'image/png',
    media_items: [
      {
        url: '/landing/hero-rooftop.png',
        type: 'image',
        aspect: '9:16',
      },
    ],
    payload: {},
    hashtags: ['hyd-builders'],
    mentions: [],
    is_pinned: false,
    created_at: '2026-12-26T12:18:00.000Z',
    updated_at: '2026-12-26T12:18:00.000Z',
  },
  {
    id: 'local-seed-post-carousel',
    city_slug: DEFAULT_CITY,
    author_id: '00000000-0000-0000-0000-000000000002',
    visibility: 'public',
    post_type: 'image',
    content:
      'Weekend scenes across Deccan dawn rides & HITEC coffee jams #meetups #hyd-builders',
    media_url: '/landing/circles-rides.png',
    media_type: 'image/png',
    media_items: [
      {
        url: '/landing/circles-rides.png',
        type: 'image',
        aspect: '1:1',
      },
      {
        url: '/landing/city-meetup.png',
        type: 'image',
        aspect: '1:1',
      },
      {
        url: '/landing/hero-rooftop.png',
        type: 'image',
        aspect: '1:1',
      },
    ],
    payload: {},
    hashtags: ['meetups', 'hyd-builders'],
    mentions: [],
    is_pinned: false,
    created_at: '2026-12-26T12:12:00.000Z',
    updated_at: '2026-12-26T12:12:00.000Z',
  },
  {
    id: 'local-seed-post-video',
    city_slug: DEFAULT_CITY,
    author_id: '00000000-0000-0000-0000-000000000002',
    visibility: 'public',
    post_type: 'video',
    content:
      'Quick clip from tonight’s HITEC City demo jam — tap Full Screen! #hyd-builders',
    media_url: '/landing/demo-clip.webm',
    media_type: 'video/webm',
    media_items: [
      {
        url: '/landing/demo-clip.webm',
        type: 'video',
        aspect: '9:16',
      },
    ],
    payload: {},
    hashtags: ['hyd-builders'],
    mentions: [],
    is_pinned: false,
    created_at: '2026-12-26T12:06:00.000Z',
    updated_at: '2026-12-26T12:06:00.000Z',
  },
  {
    id: 'local-seed-post-following-1',
    city_slug: DEFAULT_CITY,
    author_id: '00000000-0000-0000-0000-000000000003',
    visibility: 'private',
    post_type: 'image',
    content:
      'Followers-only table booked for late-night specialty coffee & code review ☕',
    media_url: '/landing/city-meetup.png',
    media_type: 'image/png',
    media_items: [
      {
        url: '/landing/city-meetup.png',
        type: 'image',
        aspect: '9:16',
      },
    ],
    payload: {},
    hashtags: [],
    mentions: [],
    is_pinned: false,
    created_at: '2026-12-26T12:02:00.000Z',
    updated_at: '2026-12-26T12:02:00.000Z',
  },
  {
    id: 'local-seed-post-own',
    author_id: '00000000-0000-0000-0000-000000000001',
    visibility: 'public',
    post_type: 'text',
    content: 'Welcome to CityCircle! Tag #biryani-hunt or #hyd-builders inline 🚀',
    media_url: null,
    media_type: null,
    payload: {},
    hashtags: ['biryani-hunt', 'hyd-builders'],
    mentions: [],
    is_pinned: false,
    created_at: '2026-12-26T11:55:00.000Z',
    updated_at: '2026-12-26T11:55:00.000Z',
  },
  {
    id: 'local-seed-post-1',
    author_id: '00000000-0000-0000-0000-000000000002',
    visibility: 'public',
    post_type: 'text',
    content:
      'Hosting a weekend AI agents & coffee jam! Drop your side project in #hyd-builders or ping @luffyxroy 🚀',
    media_url: null,
    media_type: null,
    payload: {},
    hashtags: ['hyd-builders'],
    mentions: ['luffyxroy'],
    is_pinned: false,
    created_at: '2026-12-26T11:45:00.000Z',
    updated_at: '2026-12-26T11:45:00.000Z',
  },
];

export const LOCAL_PREVIEW_COMMENTS: Comment[] = [
  {
    id: '00000000-0000-0000-0000-000000000501',
    post_id: 'local-seed-post-photo-single',
    parent_comment_id: null,
    author_id: '00000000-0000-0000-0000-000000000002',
    content: 'Rooftop golden hour in Jubilee Hills looks unreal 🔥',
    gif_url: null,
    created_at: '2026-12-26T12:20:00.000Z',
    updated_at: '2026-12-26T12:20:00.000Z',
    comment_reactions: [],
  },
];

export const LOCAL_PREVIEW_STORY_LIKES: StoryLike[] = [
  {
    story_id: 'local-seed-story-1',
    user_id: '00000000-0000-0000-0000-000000000003',
    created_at: '2026-12-26T11:58:00.000Z',
  },
];

export const LOCAL_PREVIEW_STORIES: Story[] = [
  {
    id: 'local-seed-story-1',
    author_id: '00000000-0000-0000-0000-000000000002',
    visibility: 'public',
    caption: 'Fresh chai break before shipping v2 ☕',
    media_url: STARTER_GIFS[2].url,
    media_type: 'image',
    duration_sec: 8,
    expires_at: '2027-01-05T12:00:00.000Z',
    created_at: '2026-12-26T11:50:00.000Z',
  },
  {
    id: 'local-seed-story-private-1',
    author_id: '00000000-0000-0000-0000-000000000003',
    visibility: 'followers',
    caption: 'Followers-only weekend plan check!',
    media_url: STARTER_GIFS[0].url,
    media_type: 'image',
    duration_sec: 8,
    expires_at: '2027-01-05T12:00:00.000Z',
    created_at: '2026-12-26T11:55:00.000Z',
  },
];

export const LOCAL_PREVIEW_FRIENDSHIPS: Friendship[] = [
  {
    id: 'local-seed-fr-1',
    requester_id: '00000000-0000-0000-0000-000000000001',
    addressee_id: '00000000-0000-0000-0000-000000000003',
    status: 'accepted',
    created_at: '2026-12-26T09:45:00.000Z',
    updated_at: '2026-12-26T09:50:00.000Z',
  },
];

export const LOCAL_PREVIEW_FOLLOWS: Follow[] = [
  {
    id: 'local-seed-follow-1',
    follower_id: '00000000-0000-0000-0000-000000000001',
    following_id: '00000000-0000-0000-0000-000000000003',
    status: 'accepted',
    created_at: '2026-12-26T09:45:00.000Z',
    updated_at: '2026-12-26T09:50:00.000Z',
  },
  {
    id: 'local-seed-follow-2',
    follower_id: '00000000-0000-0000-0000-000000000003',
    following_id: '00000000-0000-0000-0000-000000000001',
    status: 'accepted',
    created_at: '2026-12-26T09:46:00.000Z',
    updated_at: '2026-12-26T09:50:00.000Z',
  },
  {
    id: 'local-seed-follow-req-1',
    follower_id: '00000000-0000-0000-0000-000000000004',
    following_id: '00000000-0000-0000-0000-000000000001',
    status: 'pending',
    created_at: '2026-12-26T11:58:00.000Z',
    updated_at: '2026-12-26T11:58:00.000Z',
  },
];

export const LOCAL_PREVIEW_MESSAGES: Message[] = [
  {
    id: 'local-seed-msg-friend',
    sender_id: '00000000-0000-0000-0000-000000000003',
    recipient_id: '00000000-0000-0000-0000-000000000001',
    content: 'Yo! Up for late-night biryani & Valorant ranked at 10 PM?',
    media_url: null,
    media_type: null,
    is_request: false,
    read_at: '2026-12-26T11:40:00.000Z',
    created_at: '2026-12-26T11:35:00.000Z',
  },
  {
    id: 'local-seed-msg-request',
    sender_id: '00000000-0000-0000-0000-000000000002',
    recipient_id: '00000000-0000-0000-0000-000000000001',
    content: 'Hey @luffyxroy! Loved CityCircle — can I join the AI builders meetup?',
    media_url: null,
    media_type: null,
    is_request: true,
    read_at: null,
    created_at: '2026-12-26T11:52:00.000Z',
  },
];

export const LOCAL_PREVIEW_CIRCLES: Circle[] = [
  {
    id: '00000000-0000-0000-0000-000000000601',
    city_slug: DEFAULT_CITY,
    name: 'Deccan Weekend Riders',
    slug: 'deccan-weekend-riders',
    category: 'Bike Rides',
    description: 'Sunday dawn rides to Ananthagiri Hills, Vikarabad & Gandipet.',
    visibility: 'public',
    join_question: 'What bike do you ride and where in Hyderabad do you start?',
    member_count: 2,
    created_by: '00000000-0000-0000-0000-000000000002',
    created_at: '2026-12-26T08:00:00.000Z',
  },
  {
    id: '00000000-0000-0000-0000-000000000602',
    city_slug: DEFAULT_CITY,
    name: 'Jubilee Hills Afterhours',
    slug: 'jubilee-hills-afterhours',
    category: 'Parties',
    description: 'Invite-only rooftop socials, vinyl nights, and house mixers.',
    visibility: 'private',
    join_question: 'Why do you want to join this circle?',
    member_count: 2,
    created_by: '00000000-0000-0000-0000-000000000002',
    created_at: '2026-12-26T08:30:00.000Z',
  },
  {
    id: '00000000-0000-0000-0000-000000000603',
    city_slug: DEFAULT_CITY,
    name: 'HITEC Founders & Referrals',
    slug: 'hitech-founders-referrals',
    category: 'Companies & Jobs',
    description: 'Warm referrals, hiring threads, and builder dinners in HITEC City.',
    visibility: 'private',
    join_question: 'What are you building or looking for in Hyderabad?',
    member_count: 2,
    created_by: '00000000-0000-0000-0000-000000000001',
    created_at: '2026-12-26T09:00:00.000Z',
  },
  {
    id: '00000000-0000-0000-0000-000000000604',
    city_slug: DEFAULT_CITY,
    name: 'Gachibowli Turf & Badminton',
    slug: 'gachibowli-turf-badminton',
    category: 'Sports',
    description: 'Evening badminton courts, 7v7 football turfs, and weekend games.',
    visibility: 'public',
    join_question: 'Which sport and time slot works best for you?',
    member_count: 2,
    created_by: '00000000-0000-0000-0000-000000000003',
    created_at: '2026-12-26T09:15:00.000Z',
  },
  {
    id: '00000000-0000-0000-0000-000000000605',
    city_slug: DEFAULT_CITY,
    name: 'Irani Chai & Midnight Biryani',
    slug: 'irani-chai-midnight-biryani',
    category: 'Food & Chai',
    description: 'Old City chai crawls, café tables, and late-night biryani trails.',
    visibility: 'public',
    join_question: 'What is your go-to chai or biryani spot in Hyderabad?',
    member_count: 3,
    created_by: '00000000-0000-0000-0000-000000000001',
    created_at: '2026-12-26T09:30:00.000Z',
  },
];

export const LOCAL_PREVIEW_CIRCLE_MEMBERS: CircleMember[] = [
  {
    circle_id: '00000000-0000-0000-0000-000000000601',
    user_id: '00000000-0000-0000-0000-000000000002',
    role: 'admin',
    joined_at: '2026-12-26T08:00:00.000Z',
  },
  {
    circle_id: '00000000-0000-0000-0000-000000000601',
    user_id: '00000000-0000-0000-0000-000000000003',
    role: 'member',
    joined_at: '2026-12-26T08:10:00.000Z',
  },
  {
    circle_id: '00000000-0000-0000-0000-000000000602',
    user_id: '00000000-0000-0000-0000-000000000002',
    role: 'admin',
    joined_at: '2026-12-26T08:30:00.000Z',
  },
  {
    circle_id: '00000000-0000-0000-0000-000000000602',
    user_id: '00000000-0000-0000-0000-000000000004',
    role: 'member',
    joined_at: '2026-12-26T08:45:00.000Z',
  },
  {
    circle_id: '00000000-0000-0000-0000-000000000603',
    user_id: '00000000-0000-0000-0000-000000000001',
    role: 'admin',
    joined_at: '2026-12-26T09:00:00.000Z',
  },
  {
    circle_id: '00000000-0000-0000-0000-000000000603',
    user_id: '00000000-0000-0000-0000-000000000002',
    role: 'member',
    joined_at: '2026-12-26T09:05:00.000Z',
  },
  {
    circle_id: '00000000-0000-0000-0000-000000000604',
    user_id: '00000000-0000-0000-0000-000000000003',
    role: 'admin',
    joined_at: '2026-12-26T09:15:00.000Z',
  },
  {
    circle_id: '00000000-0000-0000-0000-000000000604',
    user_id: '00000000-0000-0000-0000-000000000004',
    role: 'member',
    joined_at: '2026-12-26T09:20:00.000Z',
  },
  {
    circle_id: '00000000-0000-0000-0000-000000000605',
    user_id: '00000000-0000-0000-0000-000000000001',
    role: 'admin',
    joined_at: '2026-12-26T09:30:00.000Z',
  },
  {
    circle_id: '00000000-0000-0000-0000-000000000605',
    user_id: '00000000-0000-0000-0000-000000000002',
    role: 'member',
    joined_at: '2026-12-26T09:35:00.000Z',
  },
  {
    circle_id: '00000000-0000-0000-0000-000000000605',
    user_id: '00000000-0000-0000-0000-000000000003',
    role: 'member',
    joined_at: '2026-12-26T09:40:00.000Z',
  },
];

export const LOCAL_PREVIEW_CIRCLE_ADMINS: CircleAdmin[] = [
  {
    id: '00000000-0000-0000-0000-000000000651',
    circle_id: '00000000-0000-0000-0000-000000000603',
    user_id: '00000000-0000-0000-0000-000000000002',
    granted_by: '00000000-0000-0000-0000-000000000001',
    created_at: '2026-12-26T09:05:00.000Z',
  },
  {
    id: '00000000-0000-0000-0000-000000000652',
    circle_id: '00000000-0000-0000-0000-000000000605',
    user_id: '00000000-0000-0000-0000-000000000003',
    granted_by: '00000000-0000-0000-0000-000000000001',
    created_at: '2026-12-26T09:40:00.000Z',
  },
];

export const LOCAL_PREVIEW_CIRCLE_REQUESTS: CircleJoinRequest[] = [
  {
    id: '00000000-0000-0000-0000-000000000701',
    circle_id: '00000000-0000-0000-0000-000000000603',
    user_id: '00000000-0000-0000-0000-000000000004',
    answer: 'Leading design systems in Kondapur — keen to trade product referrals & join dinners!',
    status: 'pending',
    created_at: '2026-12-26T11:40:00.000Z',
    reviewed_at: null,
  },
];

export const LOCAL_PREVIEW_CIRCLE_DISCUSSIONS: CircleDiscussion[] = [
  {
    id: '00000000-0000-0000-0000-000000000801',
    circle_id: '00000000-0000-0000-0000-000000000601',
    parent_id: null,
    user_id: '00000000-0000-0000-0000-000000000002',
    content: '5:45 AM rollup at Narsingi toll this Sunday — Ananthagiri breakfast loop!',
    gif_url: null,
    created_at: '2026-12-26T10:15:00.000Z',
  },
  {
    id: '00000000-0000-0000-0000-000000000802',
    circle_id: '00000000-0000-0000-0000-000000000601',
    parent_id: '00000000-0000-0000-0000-000000000801',
    user_id: '00000000-0000-0000-0000-000000000003',
    content: 'Count me in! Bringing spare GoPro mount.',
    gif_url: null,
    created_at: '2026-12-26T10:22:00.000Z',
  },
  {
    id: '00000000-0000-0000-0000-000000000803',
    circle_id: '00000000-0000-0000-0000-000000000602',
    parent_id: null,
    user_id: '00000000-0000-0000-0000-000000000002',
    content: 'Secret rooftop guestlist drops Friday 8 PM inside this circle only.',
    gif_url: null,
    created_at: '2026-12-26T10:45:00.000Z',
  },
  {
    id: '00000000-0000-0000-0000-000000000804',
    circle_id: '00000000-0000-0000-0000-000000000603',
    parent_id: null,
    user_id: '00000000-0000-0000-0000-000000000001',
    content: 'Drop open engineering & product roles in HITEC City below.',
    gif_url: null,
    created_at: '2026-12-26T11:00:00.000Z',
  },
];

export const LOCAL_PREVIEW_NOTIFICATIONS: AppNotification[] = [
  {
    id: '00000000-0000-0000-0000-000000000902',
    recipient_id: '00000000-0000-0000-0000-000000000001',
    actor_id: '00000000-0000-0000-0000-000000000002',
    kind: 'post_comment',
    circle_id: null,
    post_id: 'local-seed-post-photo-single',
    comment_id: '00000000-0000-0000-0000-000000000501',
    story_id: null,
    message: '@ananya_ai commented on your post',
    read_at: null,
    created_at: '2026-12-26T12:20:00.000Z',
  },
  {
    id: '00000000-0000-0000-0000-000000000901',
    recipient_id: '00000000-0000-0000-0000-000000000001',
    actor_id: '00000000-0000-0000-0000-000000000004',
    kind: 'circle_join_request',
    circle_id: '00000000-0000-0000-0000-000000000603',
    post_id: null,
    comment_id: null,
    story_id: null,
    message: '@meera_ux requested to join HITEC Founders & Referrals',
    read_at: null,
    created_at: '2026-12-26T11:40:00.000Z',
  },
  {
    id: '00000000-0000-0000-0000-000000000903',
    recipient_id: '00000000-0000-0000-0000-000000000001',
    actor_id: '00000000-0000-0000-0000-000000000003',
    kind: 'post_like',
    circle_id: null,
    post_id: 'local-seed-post-own',
    comment_id: null,
    story_id: null,
    message: '@karthik_dev liked your post',
    read_at: '2026-12-25T09:10:00.000Z',
    created_at: '2026-12-24T09:00:00.000Z',
  },
];
