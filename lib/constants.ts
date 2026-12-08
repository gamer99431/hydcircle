import type { GifItem, ThemePaletteId } from './types';

export const AVATARS = ['🦊', '🤖', '🐯', '🦉', '🥷', '🐼', '🐱', '🚀'];

export const INTERESTS = [
  { id: 'food', label: 'Food & Biryani', emoji: '🍛' },
  { id: 'tech', label: 'Tech & Jobs', emoji: '💻' },
  { id: 'ai', label: 'AI & Builders', emoji: '🤖' },
  { id: 'startups', label: 'Startups', emoji: '🚀' },
  { id: 'gaming', label: 'Gaming', emoji: '🎮' },
  { id: 'cafes', label: 'Cafes & Chai', emoji: '☕' },
  { id: 'meetups', label: 'Meetups', emoji: '🤝' },
  { id: 'movies', label: 'Movies & Arts', emoji: '🎬' },
] as const;

export const LOOKING_FOR_TAGS = [
  'Chai Buddy',
  'Co-founder',
  'Gaming Squad',
  'Job Referral',
] as const;

export const QUICK_EMOJIS = [
  '🔥', '🍛', '☕', '🚀', '💻', '🎮', '🤝', '✨',
  '😂', '🙌', '💯', '🎉', '❤️', '👀', '🏆', '⚡',
];

export const CURATED_GIFS: GifItem[] = [
  {
    id: 'biryani-love',
    title: 'Biryani Time!',
    subtitle: 'Extra raita please',
    emoji: '🍛✨',
    bg: 'from-amber-500 via-orange-600 to-rose-600',
  },
  {
    id: 'irani-chai',
    title: 'Chai Break?',
    subtitle: 'Osmania biscuit mandatory',
    emoji: '☕🍪',
    bg: 'from-amber-700 via-yellow-600 to-orange-500',
  },
  {
    id: 'ship-it',
    title: 'Ship It!',
    subtitle: 'Deployed on Friday',
    emoji: '🚀💻',
    bg: 'from-violet-600 via-indigo-600 to-blue-600',
  },
  {
    id: 'gg-squad',
    title: 'GG Squad!',
    subtitle: 'Queue up tonight',
    emoji: '🎮🏆',
    bg: 'from-emerald-500 via-teal-600 to-cyan-600',
  },
  {
    id: 'mind-blown',
    title: 'Mind Blown',
    subtitle: 'Peak Hyd energy',
    emoji: '🤯⚡',
    bg: 'from-fuchsia-600 via-purple-600 to-indigo-600',
  },
  {
    id: 'lets-go',
    title: 'Count Me In!',
    subtitle: 'See you there',
    emoji: '🙌🔥',
    bg: 'from-rose-500 via-pink-600 to-orange-500',
  },
];

export const MOMENT_GRADIENTS = [
  'from-violet-600 via-purple-600 to-fuchsia-600',
  'from-amber-500 via-orange-600 to-rose-600',
  'from-emerald-600 via-teal-600 to-cyan-600',
  'from-slate-800 via-indigo-800 to-violet-700',
  'from-rose-600 via-pink-600 to-amber-500',
];

export const REPORT_REASONS = [
  'Spam or misleading promotion',
  'Harassment or hate speech',
  'Scam / fake job posting',
  'Off-topic or inappropriate content',
  'Privacy violation (doxxing)',
];

export const THEME_PALETTES: {
  id: ThemePaletteId;
  name: string;
  swatch: string;
  description: string;
}[] = [
  {
    id: 'violet',
    name: 'Midnight Slate & Violet',
    swatch: '#7c3aed',
    description: 'Crisp slate with electric violet accents',
  },
  {
    id: 'coral',
    name: 'Matte Charcoal & Coral',
    swatch: '#f45d48',
    description: 'Warm matte charcoal with vibrant coral',
  },
  {
    id: 'gold',
    name: 'Charcoal & Deccan Gold',
    swatch: '#d97706',
    description: 'Rich Hyderabad Deccan gold highlights',
  },
  {
    id: 'mint',
    name: 'Deep Pine & Mint',
    swatch: '#10b981',
    description: 'Calm forest pine with fresh mint accents',
  },
];

export function getInterestMeta(id: string) {
  return (
    INTERESTS.find((i) => i.id === id) ?? {
      id,
      label: id,
      emoji: '✨',
    }
  );
}

export function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const sec = Math.max(1, Math.floor(diffMs / 1000));
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#([a-zA-Z0-9_-]+)/g) ?? [];
  return Array.from(
    new Set(matches.map((m) => m.slice(1).toLowerCase()))
  );
}

export function inferInterestFromText(
  text: string,
  fallback = 'food'
): string {
  const lower = text.toLowerCase();
  if (/\b(biryani|haleem|mandi|dosa|food|restaurant|shawarma|diner)\b/.test(lower))
    return 'food';
  if (/\b(ai|llm|agent|gpt|gemini|ml|builder|ship|indie)\b/.test(lower))
    return 'ai';
  if (/\b(job|hiring|referral|sde|engineer|tech|hitech|interview|react|next)\b/.test(lower))
    return 'tech';
  if (/\b(startup|founder|cofounder|pitch|seed|vc|saas)\b/.test(lower))
    return 'startups';
  if (/\b(valorant|bgmi|cs2|fifa|gaming|squad|lfg|rank|ps5)\b/.test(lower))
    return 'gaming';
  if (/\b(chai|cafe|coffee|espresso|roastery|irani|biscuit)\b/.test(lower))
    return 'cafes';
  if (/\b(meetup|run|kbr|cycling|hangout|rsvp|weekend|trek)\b/.test(lower))
    return 'meetups';
  if (/\b(movie|film|cinema|art|theatre|music|concert|imax)\b/.test(lower))
    return 'movies';
  return fallback;
}
