import type { Channel, Post } from './types';

export interface RichTextToken {
  type: 'text' | 'hashtag' | 'mention';
  value: string;
  raw: string;
}

/**
 * Extracts unique lowercase `#channel` / `#hashtag` slugs inline from post text.
 * Normalizes underscores to hyphens so `#biryani_hunt` and `#biryani-hunt` align cleanly.
 */
export function extractHashtags(text: string): string[] {
  if (!text) return [];
  const seen = new Set<string>();
  const regex = /(?:^|[\s([{"'])#([a-zA-Z0-9_-]{2,36})\b/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const clean = match[1]
      .toLowerCase()
      .replace(/_/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (clean.length >= 2 && !seen.has(clean)) {
      seen.add(clean);
    }
  }
  return Array.from(seen);
}

/**
 * Extracts unique lowercase `@username` mentions inline from post text,
 * ignoring email addresses such as `name@example.com`.
 */
export function extractMentions(text: string): string[] {
  if (!text) return [];
  const seen = new Set<string>();
  const regex = /(?:^|[\s([{"'])@([a-zA-Z0-9_]{3,24})\b/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const clean = match[1].toLowerCase();
    if (clean.length >= 3 && !seen.has(clean)) {
      seen.add(clean);
    }
  }
  return Array.from(seen);
}

/**
 * Tokenizes post/comment text into plain text, clickable `#hashtag`, and clickable `@mention` segments.
 */
export function tokenizeRichText(text: string): RichTextToken[] {
  if (!text) return [];
  const tokens: RichTextToken[] = [];
  const regex = /(^|[\s([{"'])([#@][a-zA-Z0-9_-]{2,36})\b/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const leading = match[1];
    const tokenRaw = match[2];
    const tokenStart = match.index + leading.length;

    if (tokenStart > lastIndex) {
      tokens.push({
        type: 'text',
        value: text.slice(lastIndex, tokenStart),
        raw: text.slice(lastIndex, tokenStart),
      });
    }

    if (tokenRaw.startsWith('#')) {
      const slug = tokenRaw
        .slice(1)
        .toLowerCase()
        .replace(/_/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-+|-+$/g, '');
      if (slug.length >= 2) {
        tokens.push({ type: 'hashtag', value: slug, raw: tokenRaw });
      } else {
        tokens.push({ type: 'text', value: tokenRaw, raw: tokenRaw });
      }
    } else {
      const handle = tokenRaw.slice(1).toLowerCase();
      if (/^[a-z0-9_]{3,24}$/.test(handle)) {
        tokens.push({ type: 'mention', value: handle, raw: tokenRaw });
      } else {
        tokens.push({ type: 'text', value: tokenRaw, raw: tokenRaw });
      }
    }

    lastIndex = tokenStart + tokenRaw.length;
  }

  if (lastIndex < text.length) {
    tokens.push({
      type: 'text',
      value: text.slice(lastIndex),
      raw: text.slice(lastIndex),
    });
  }

  return tokens;
}

/**
 * Deterministic relative timestamp helper using caller-supplied `nowMs`.
 */
export function formatRelativeTime(isoDate: string, nowMs: number): string {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return 'just now';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 45) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  const d = new Date(ts);
  return d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}

/**
 * Ranks public posts for the "For You" tab using user interests, channel topics, and recency.
 */
export function scorePostForYou(
  post: Post,
  userInterests: string[],
  channels: Pick<Channel, 'slug' | 'topic'>[],
  likeCount: number,
  commentCount: number,
  nowMs: number
): number {
  let score = post.is_pinned ? 1000 : 0;
  const interestSet = new Set(userInterests.map((i) => i.toLowerCase()));
  const channelTopicMap = new Map(
    channels.map((ch) => [ch.slug.toLowerCase(), ch.topic.toLowerCase()])
  );

  for (const tag of post.hashtags) {
    const lowerTag = tag.toLowerCase();
    if (interestSet.has(lowerTag)) {
      score += 35;
    }
    const mappedTopic = channelTopicMap.get(lowerTag);
    if (mappedTopic && interestSet.has(mappedTopic)) {
      score += 35;
    }
  }

  const lowerContent = post.content.toLowerCase();
  for (const interest of interestSet) {
    if (lowerContent.includes(interest)) {
      score += 14;
    }
  }

  score += Math.min(30, likeCount * 3 + commentCount * 4);

  const createdMs = Date.parse(post.created_at);
  if (!Number.isNaN(createdMs) && nowMs > 0) {
    const ageHours = Math.max(0, (nowMs - createdMs) / (1000 * 60 * 60));
    score += Math.max(0, 48 - ageHours);
  }

  return score;
}

export const QUICK_EMOJIS = [
  '🍛',
  '☕',
  '🚀',
  '💻',
  '🎮',
  '🔥',
  '🙌',
  '🤝',
  '😂',
  '❤️',
  '✨',
  '🏏',
] as const;

function makeReactionStickerSvg(
  emoji: string,
  title: string,
  bgStart: string,
  bgEnd: string
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">
    <defs>
      <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${bgStart}"/>
        <stop offset="100%" stop-color="${bgEnd}"/>
      </linearGradient>
    </defs>
    <rect width="320" height="180" rx="24" fill="url(#g)"/>
    <text x="160" y="96" font-size="56" text-anchor="middle">
      ${emoji}
      <animateTransform attributeName="transform" type="translate" values="0 -4; 0 4; 0 -4" dur="1.4s" repeatCount="indefinite"/>
    </text>
    <text x="160" y="148" font-family="system-ui, sans-serif" font-size="20" font-weight="800" fill="#ffffff" text-anchor="middle">${title}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export interface StarterGifOption {
  id: string;
  label: string;
  url: string;
}

export const STARTER_GIFS: readonly StarterGifOption[] = [
  {
    id: 'biryani',
    label: 'Biryani Time',
    url: makeReactionStickerSvg('🍛', 'BIRYANI TIME!', '#7c2d12', '#ea580c'),
  },
  {
    id: 'shipped',
    label: 'Shipped It',
    url: makeReactionStickerSvg('🚀', 'SHIPPED IT!', '#3b0764', '#7c3aed'),
  },
  {
    id: 'chai',
    label: 'Irani Chai Break',
    url: makeReactionStickerSvg('☕', 'CHAI BREAK', '#713f12', '#ca8a04'),
  },
  {
    id: 'squad',
    label: 'Squad Up',
    url: makeReactionStickerSvg('🎮', 'SQUAD UP!', '#064e3b', '#10b981'),
  },
  {
    id: 'facts',
    label: '100% Facts',
    url: makeReactionStickerSvg('🔥', '100% FACTS', '#881337', '#e11d48'),
  },
  {
    id: 'weekend',
    label: 'Weekend Plan',
    url: makeReactionStickerSvg('🤝', 'COUNT ME IN', '#1e3a8a', '#2563eb'),
  },
] as const;
