export const CIRCLE_CATEGORIES = [
  'Technology & AI',
  'Startups & Founders',
  'Motorcycles & Rides',
  'Food & Chai',
  'Fitness & Running',
  'Gaming & Esports',
  'Music & Concerts',
  'Movies & Cinema',
  'Anime & Manga',
  'Photography & Film',
  'Art & Design',
  'Books & Writing',
  'Travel & Weekend Trips',
  'Sports & Cricket',
  'Campus & Students',
  'Career & Jobs',
  'Finance & Investing',
  'Pets & Animals',
  'Nightlife & Social',
  'Fashion & Streetwear',
  'Wellness & Mindfulness',
  'DIY & Cars',
  'Comedy & Memes',
  'Neighborhood & Local',
] as const;

export type CircleCategoryName = (typeof CIRCLE_CATEGORIES)[number];

export const MAX_CIRCLE_DESCRIPTION_LENGTH = 180;
export const MAX_CIRCLE_CATEGORIES = 3;
export const MIN_CIRCLE_CATEGORIES = 1;
export const MIN_CIRCLE_NAME_LENGTH = 2;
export const MAX_CIRCLE_NAME_LENGTH = 50;
export const MAX_CIRCLE_SLUG_LENGTH = 60;

export const CATEGORY_LIMIT_NOTICE =
  'You can select up to 3 categories.';

export const MATURE_CONTENT_PREFERENCES_STORAGE_KEY =
  'citycircle_mature_preferences_v1';

export const DEFAULT_MATURE_CONTENT_PREFERENCES = {
  showMatureContent: false,
  blurMatureMedia: true,
  matureAgeConfirmedAt: null,
} as const;

export const MATURE_AGE_GATE_SUBTITLE =
  'Marks this circle as 18+ and hides it from users who have not enabled Mature Content.';

export const CATEGORY_SET: ReadonlySet<string> = new Set(CIRCLE_CATEGORIES);
