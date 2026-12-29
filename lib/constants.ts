import type { City, DmPolicy, PaletteId, PresenceStatus } from './types';

export const DEFAULT_CITY = 'hyderabad';
export const PREVIEW_CITIES: City[] = [
  { slug: DEFAULT_CITY, name: 'Hyderabad', is_live: true, sort_order: 1 },
  { slug: 'bengaluru', name: 'Bengaluru', is_live: false, sort_order: 2 },
  { slug: 'mumbai', name: 'Mumbai', is_live: false, sort_order: 3 },
  { slug: 'delhi-ncr', name: 'Delhi NCR', is_live: false, sort_order: 4 },
  { slug: 'pune', name: 'Pune', is_live: false, sort_order: 5 },
  { slug: 'chennai', name: 'Chennai', is_live: false, sort_order: 6 },
];

export interface InterestOption {
  id: string;
  label: string;
  emoji: string;
}

export const INTERESTS: readonly InterestOption[] = [
  { id: 'food', label: 'Food & Biryani', emoji: '🍛' },
  { id: 'tech', label: 'Tech & Jobs', emoji: '💻' },
  { id: 'ai', label: 'AI & Builders', emoji: '🤖' },
  { id: 'startups', label: 'Startups', emoji: '🚀' },
  { id: 'gaming', label: 'Gaming', emoji: '🎮' },
  { id: 'cafes', label: 'Cafes & Chai', emoji: '☕' },
  { id: 'meetups', label: 'Meetups', emoji: '🤝' },
  { id: 'arts', label: 'Movies & Arts', emoji: '🎬' },
] as const;

export const AVATAR_ICONS = [
  '🦊',
  '🤖',
  '🐯',
  '🦉',
  '🥷',
  '🐼',
  '🐱',
  '🚀',
] as const;

export interface AvatarPreset {
  id: string;
  label: string;
  roleTag: string;
  gender: 'male' | 'female';
  src: string;
  fallbackIcon: string;
}

export const ANIME_AVATARS: readonly AvatarPreset[] = [
  {
    id: 'male-techie',
    label: 'Arjun',
    roleTag: 'Techie',
    gender: 'male',
    src: '/avatars/anime/male-techie.jpg',
    fallbackIcon: '💻',
  },
  {
    id: 'male-foodie',
    label: 'Rohan',
    roleTag: 'Chai Foodie',
    gender: 'male',
    src: '/avatars/anime/male-foodie.jpg',
    fallbackIcon: '☕',
  },
  {
    id: 'male-gamer',
    label: 'Vikram',
    roleTag: 'Gamer',
    gender: 'male',
    src: '/avatars/anime/male-gamer.jpg',
    fallbackIcon: '🎮',
  },
  {
    id: 'male-creator',
    label: 'Siddharth',
    roleTag: 'Creator',
    gender: 'male',
    src: '/avatars/anime/male-creator.jpg',
    fallbackIcon: '🚀',
  },
  {
    id: 'female-techie',
    label: 'Ananya',
    roleTag: 'Techie',
    gender: 'female',
    src: '/avatars/anime/female-techie.jpg',
    fallbackIcon: '🤖',
  },
  {
    id: 'female-foodie',
    label: 'Kavya',
    roleTag: 'Chai Foodie',
    gender: 'female',
    src: '/avatars/anime/female-foodie.jpg',
    fallbackIcon: '🍛',
  },
  {
    id: 'female-gamer',
    label: 'Nisha',
    roleTag: 'Gamer',
    gender: 'female',
    src: '/avatars/anime/female-gamer.jpg',
    fallbackIcon: '🎮',
  },
  {
    id: 'female-creator',
    label: 'Meera',
    roleTag: 'Creator',
    gender: 'female',
    src: '/avatars/anime/female-creator.jpg',
    fallbackIcon: '🦉',
  },
] as const;

export interface PaletteOption {
  id: PaletteId;
  name: string;
  subtitle: string;
  lightSwatch: string;
  darkSwatch: string;
}

export const DEFAULT_PALETTE: PaletteId = 'mono';

export const PALETTES: readonly PaletteOption[] = [
  {
    id: 'mono',
    name: 'Black & White',
    subtitle: 'Clean white & black (light) · true black & white (dark)',
    lightSwatch: '#000000',
    darkSwatch: '#ffffff',
  },
  {
    id: 'violet',
    name: 'Midnight Violet',
    subtitle: 'Crisp slate & royal violet',
    lightSwatch: '#6d28d9',
    darkSwatch: '#8b5cf6',
  },
  {
    id: 'coral',
    name: 'Charcoal & Coral',
    subtitle: 'Warm matte charcoal & terracotta coral',
    lightSwatch: '#c2410c',
    darkSwatch: '#f97352',
  },
  {
    id: 'gold',
    name: 'Deccan Gold',
    subtitle: 'Sandstone & warm Deccan gold',
    lightSwatch: '#a16207',
    darkSwatch: '#eab308',
  },
  {
    id: 'mint',
    name: 'Pine & Mint',
    subtitle: 'Deep pine & fresh emerald mint',
    lightSwatch: '#047857',
    darkSwatch: '#10b981',
  },
] as const;

export const DM_POLICY_OPTIONS: readonly {
  id: DmPolicy;
  label: string;
  description: string;
}[] = [
  {
    id: 'request',
    label: 'Request DM',
    description:
      "Messages from people you don't follow land in your Requests tab (1 text invite limit) until you accept.",
  },
  {
    id: 'everyone',
    label: 'Everyone',
    description:
      'Followers reach your Inbox directly; non-followers still start as a safe Message Request.',
  },
] as const;

export const PRESENCE_OPTIONS: readonly {
  id: PresenceStatus;
  label: string;
  dotClass: string;
}[] = [
  { id: 'online', label: 'Online', dotClass: 'bg-emerald-500' },
  { id: 'away', label: 'Away', dotClass: 'bg-amber-400' },
  { id: 'offline', label: 'Offline', dotClass: 'bg-slate-400' },
] as const;

export const BRAND_GLYPHS = ['HC', '💻', '🍛', '🤝', '☕', '🎮'] as const;

export const THEME_STORAGE_KEYS = {
  palette: 'hydcircle_palette_v2',
  mode: 'hydcircle_mode',
  event: 'hydcircle-theme-change',
} as const;

export const GENDER_OPTIONS = [
  'Prefer not to say',
  'Female',
  'Male',
  'Non-binary',
] as const;

export interface DefaultChannelSeed {
  slug: string;
  name: string;
  topic: string;
  description: string;
}

export const DEFAULT_CHANNELS: readonly DefaultChannelSeed[] = [
  {
    slug: 'biryani-hunt',
    name: 'Biryani Hunt',
    topic: 'food',
    description:
      'Best dum biryani, haleem, mandi & late-night food trails across Hyderabad',
  },
  {
    slug: 'hitech-jobs',
    name: 'HITEC Jobs & Referrals',
    topic: 'tech',
    description:
      'Referrals, open tech roles, interview prep & career talk in Hyderabad',
  },
  {
    slug: 'hyd-builders',
    name: 'Hyderabad Builders',
    topic: 'ai',
    description:
      'AI engineers, indie hackers, weekend shippers & demo nights',
  },
  {
    slug: 'kbr-sunday-runs',
    name: 'Weekend Runs & Meetups',
    topic: 'meetups',
    description:
      'Morning runs, cycling clubs & casual community meetups',
  },
  {
    slug: 'chai-and-cafes',
    name: 'Chai & Work Cafes',
    topic: 'cafes',
    description:
      'Irani chai stops, specialty roasters & work-friendly cafes',
  },
  {
    slug: 'hyd-gamers',
    name: 'Hyderabad Gamers',
    topic: 'gaming',
    description:
      'Valorant, BGMI, EA FC, CS2 squads & weekend LAN nights',
  },
] as const;
