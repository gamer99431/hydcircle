export type GifMood = 'Trending' | 'Haha' | 'Fire' | 'Chai' | 'GG' | 'Love';

export const GIF_MOODS: readonly GifMood[] = [
  'Trending',
  'Haha',
  'Fire',
  'Chai',
  'GG',
  'Love',
] as const;

export interface GifResult {
  id: string;
  title: string;
  previewUrl: string;
  gifUrl: string;
}

interface BuiltinGif extends GifResult {
  mood: GifMood;
  keywords: readonly string[];
}

function mediaGiphyUrl(id: string, variant: 'giphy.gif' | '200w.gif'): string {
  return `https://media.giphy.com/media/${id}/${variant}`;
}

function buildBuiltinGif(
  mood: GifMood,
  id: string,
  title: string,
  keywords: readonly string[]
): BuiltinGif {
  return {
    id,
    title,
    mood,
    keywords,
    previewUrl: mediaGiphyUrl(id, '200w.gif'),
    gifUrl: mediaGiphyUrl(id, 'giphy.gif'),
  };
}

// Verified public media.giphy.com reaction GIFs used as an always-available
// fallback whenever a GIPHY_API_KEY is not configured (or upstream fails).
const BUILTIN_GIPHY_GIFS: readonly BuiltinGif[] = [
  // Trending
  buildBuiltinGif('Trending', 'l3q2K5jinAlChoCLS', 'Mind Blown', [
    'trending',
    'popular',
    'mind blown',
    'wow',
    'reaction',
  ]),
  buildBuiltinGif('Trending', '3o7btPCcdNniyf0ArS', 'Wow Reaction', [
    'trending',
    'popular',
    'wow',
    'surprised',
    'reaction',
  ]),
  buildBuiltinGif('Trending', 'wzqCepiFLXVPujU74f', 'Thumbs Up', [
    'trending',
    'popular',
    'thumbs up',
    'approve',
    'nice',
    'reaction',
  ]),
  buildBuiltinGif('Trending', 'gZEBpuOkPuydi', 'Good Vibes', [
    'trending',
    'popular',
    'vibes',
    'happy',
    'dance',
    'reaction',
  ]),
  buildBuiltinGif('Trending', 'IpXg8GcqXlQXu', 'Big Hug', [
    'trending',
    'popular',
    'hug',
    'wholesome',
    'reaction',
  ]),

  // Haha
  buildBuiltinGif('Haha', 'anYBNhqT2BYcg', 'Laughing Out Loud', [
    'haha',
    'laugh',
    'lol',
    'funny',
    'laughing',
  ]),
  buildBuiltinGif('Haha', '12PIT4DOj6Tgek', 'Vintage Laugh', [
    'haha',
    'laugh',
    'lol',
    'funny',
    'laughing',
  ]),
  buildBuiltinGif('Haha', 'IdzjKzFaYTziC5siJS', 'Crying Laughing', [
    'haha',
    'laugh',
    'crying',
    'lol',
    'funny',
  ]),
  buildBuiltinGif('Haha', '2g6sCTsSoVuSfSxK4W', 'Cat Laugh', [
    'haha',
    'laugh',
    'cat',
    'lol',
    'funny',
  ]),
  buildBuiltinGif('Haha', 'fUYhyT9IjftxrxJXcE', 'Funny LOL', [
    'haha',
    'laugh',
    'lol',
    'funny',
    'mood',
  ]),

  // Fire
  buildBuiltinGif('Fire', '1n4iuWZFnTeN6qvdpD', 'This Is Fine', [
    'fire',
    'flame',
    'this is fine',
    'hot',
    'meme',
  ]),
  buildBuiltinGif('Fire', 'bsRSKZhTXgDXa', 'Fire Reaction', [
    'fire',
    'flame',
    'burning',
    'hot',
  ]),
  buildBuiltinGif('Fire', 'oZYBdbW7TnhEQ', 'Dark Burning Fire', [
    'fire',
    'flame',
    'burning',
    'hot',
  ]),
  buildBuiltinGif('Fire', 'oDLAcY9w6XpExos0RP', 'Flame On', [
    'fire',
    'flame',
    'burning',
    'hot',
  ]),
  buildBuiltinGif('Fire', 'RkhMKpIYLT9sukfuXg', 'Firewall Flame', [
    'fire',
    'flame',
    'burning',
    'hot',
  ]),

  // Chai
  buildBuiltinGif('Chai', 'l1EthufrdtKeqyBeU', 'Chai Break', [
    'chai',
    'tea',
    'coffee',
    'break',
    'hyderabad',
  ]),
  buildBuiltinGif('Chai', 'i1T0cqIGtwHdH7EYif', 'Masala Chai', [
    'chai',
    'tea',
    'masala',
    'coffee',
  ]),
  buildBuiltinGif('Chai', '3ohzA7FK4ef6BiXx3q', 'Cutting Chai', [
    'chai',
    'tea',
    'coffee',
    'cutting',
  ]),
  buildBuiltinGif('Chai', '3ogwG30qLMRgK25TCU', 'Irani Chai', [
    'chai',
    'tea',
    'irani',
    'coffee',
  ]),
  buildBuiltinGif('Chai', 'xUPJPdhwnLGZYl0mzu', 'Tea Time', [
    'chai',
    'tea',
    'coffee',
    'time',
  ]),

  // GG
  buildBuiltinGif('GG', 'yziuK6WtDFMly', 'GG Cheers', [
    'gg',
    'good game',
    'cheers',
    'win',
    'gaming',
  ]),
  buildBuiltinGif('GG', 'y0NFayaBeiWEU', 'Game On', [
    'gg',
    'game',
    'gaming',
    'gamer',
    'videogames',
  ]),
  buildBuiltinGif('GG', 'U6mdTd5vdmDkhdFaxE', 'Wait For Fortnite', [
    'gg',
    'game',
    'gaming',
    'fortnite',
    'gamer',
  ]),
  buildBuiltinGif('GG', '14hVsVZomE4hj2', 'Video Games', [
    'gg',
    'game',
    'gaming',
    'video games',
    'gamer',
  ]),
  buildBuiltinGif('GG', 'jow0htwvROxzepF0UZ', 'Game On Neon', [
    'gg',
    'game',
    'gaming',
    'gamer',
    'loot',
  ]),

  // Love
  buildBuiltinGif('Love', 'Z21HJj2kz9uBG', 'Cute Love', [
    'love',
    'heart',
    'cute',
    'aww',
    'romance',
  ]),
  buildBuiltinGif('Love', 'IarkL8sxk3LJ6LLFv8', 'Cat Love', [
    'love',
    'heart',
    'cat',
    'cute',
    'aww',
  ]),
  buildBuiltinGif('Love', 'xLboopk72jUYhpnxaD', 'Aww Love', [
    'love',
    'heart',
    'aww',
    'cute',
  ]),
  buildBuiltinGif('Love', 'TcXuk3AuJpekE', 'Love Heart', [
    'love',
    'heart',
    'romance',
  ]),
  buildBuiltinGif('Love', 'gjHkRHSuHqu99y9Yjt', 'Bear Hug', [
    'love',
    'heart',
    'hug',
    'bear',
    'cute',
  ]),
] as const;

function stripBuiltinMetadata(gif: BuiltinGif): GifResult {
  return {
    id: gif.id,
    title: gif.title,
    previewUrl: gif.previewUrl,
    gifUrl: gif.gifUrl,
  };
}

export const FALLBACK_GIPHY_GIFS: readonly GifResult[] =
  BUILTIN_GIPHY_GIFS.map(stripBuiltinMetadata);

const GIPHY_ID_RE = /^[A-Za-z0-9]{6,64}$/;

function canonicalGiphyGif(id: string): string {
  return mediaGiphyUrl(id, 'giphy.gif');
}

function parseGiphyId(value: string): string | null {
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    // Keep the raw segment when percent-decoding fails.
  }
  return GIPHY_ID_RE.test(decoded) ? decoded : null;
}

function extractMediaGifId(segments: readonly string[]): string | null {
  if (segments.length < 3) return null;
  if (segments[segments.length - 1]?.toLowerCase() !== 'giphy.gif') {
    return null;
  }
  const mediaIndex = segments.findIndex(
    (segment) => segment.toLowerCase() === 'media'
  );
  if (mediaIndex < 0 || mediaIndex >= segments.length - 2) return null;
  return parseGiphyId(segments[segments.length - 2] ?? '');
}

/**
 * Validates a pasted GIF URL and resolves GIPHY share / embed / media links to
 * a direct animated media.giphy.com GIF. Safe direct https .gif/.webp URLs
 * from other hosts are also accepted.
 */
export function resolveGifUrl(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;

  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split('/').filter(Boolean);

  if (host === 'giphy.com' || host === 'www.giphy.com') {
    const first = segments[0]?.toLowerCase();

    if (first === 'embed' && segments[1]) {
      const id = parseGiphyId(segments[1]);
      if (id) return canonicalGiphyGif(id);
    }

    if (first === 'gifs' && segments.length >= 2) {
      const slug = segments[segments.length - 1] ?? '';
      const trailingId = /-([A-Za-z0-9]{6,64})$/.exec(slug)?.[1];
      const id = trailingId
        ? parseGiphyId(trailingId)
        : parseGiphyId(slug);
      if (id) return canonicalGiphyGif(id);
    }

    const mediaId = extractMediaGifId(segments);
    if (mediaId) return canonicalGiphyGif(mediaId);
  }

  if (host === 'i.giphy.com') {
    const file = segments[0] ?? '';
    const match = /^([A-Za-z0-9]{6,64})\.(?:gif|webp)$/i.exec(file);
    if (match) return canonicalGiphyGif(match[1]);
    const mediaId = extractMediaGifId(segments);
    if (mediaId) return canonicalGiphyGif(mediaId);
  }

  if (/^media[0-9]*\.giphy\.com$/.test(host)) {
    const mediaId = extractMediaGifId(segments);
    if (mediaId) return canonicalGiphyGif(mediaId);
  }

  // Accept direct safe animated raster URLs. SVG and arbitrary pages are
  // intentionally rejected.
  if (/\.(?:gif|webp)$/i.test(url.pathname)) {
    return url.toString();
  }

  return null;
}

/**
 * Filters the verified built-in GIPHY fallback grid by mood or search terms.
 * An empty query returns the full rich fallback grid.
 */
export function filterFallbackGifs(query: string): GifResult[] {
  const clean = (query || '').trim().toLowerCase();
  if (!clean) {
    return BUILTIN_GIPHY_GIFS.map(stripBuiltinMetadata);
  }

  const exactMood = GIF_MOODS.find(
    (mood) => mood.toLowerCase() === clean
  );
  if (exactMood) {
    return BUILTIN_GIPHY_GIFS.filter((gif) => gif.mood === exactMood).map(
      stripBuiltinMetadata
    );
  }

  const terms = clean.split(/\s+/).filter(Boolean);
  const matches = BUILTIN_GIPHY_GIFS.filter((gif) => {
    const haystack =
      `${gif.title} ${gif.mood} ${gif.keywords.join(' ')}`.toLowerCase();
    return haystack.includes(clean) || terms.every((term) => haystack.includes(term));
  });

  return matches.map(stripBuiltinMetadata);
}
