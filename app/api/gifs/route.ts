import { NextResponse } from 'next/server';
import {
  filterFallbackGifs,
  resolveGifUrl,
  type GifResult,
} from '@/lib/gif-utils';

const GIPHY_API_BASE = 'https://api.giphy.com/v1/gifs';
const GIPHY_RATING = 'pg-13';
const GIPHY_LIMIT = 24;
const MAX_QUERY_LENGTH = 80;

interface GiphyImageVariant {
  url?: unknown;
}

interface GiphyApiGif {
  id?: unknown;
  title?: unknown;
  images?: Record<string, GiphyImageVariant | undefined>;
}

function asHttpsGifUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const resolved = resolveGifUrl(value);
  if (resolved) return resolved;
  const trimmed = value.trim();
  if (!trimmed.startsWith('https://')) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function mapGiphyApiResults(payload: unknown): GifResult[] {
  if (!payload || typeof payload !== 'object') return [];
  const data = (payload as { data?: unknown }).data;
  if (!Array.isArray(data)) return [];

  const results: GifResult[] = [];
  const seen = new Set<string>();

  for (const raw of data as GiphyApiGif[]) {
    if (!raw || typeof raw !== 'object') continue;
    const images = raw.images ?? {};
    const rawGifUrl =
      images.original?.url ??
      images.downsized?.url ??
      images.fixed_height?.url ??
      images.fixed_width?.url;
    const gifUrl = asHttpsGifUrl(rawGifUrl);
    if (!gifUrl) continue;

    const rawPreviewUrl =
      images.fixed_width?.url ??
      images.fixed_height_small?.url ??
      images.downsized_small?.url ??
      images.preview_gif?.url ??
      rawGifUrl;
    const previewUrl = asHttpsGifUrl(rawPreviewUrl) ?? gifUrl;

    const id =
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : gifUrl;
    if (seen.has(id)) continue;
    seen.add(id);

    const title =
      typeof raw.title === 'string' && raw.title.trim()
        ? raw.title.trim().slice(0, 120)
        : 'GIPHY Reaction';

    results.push({ id, title, previewUrl, gifUrl });
    if (results.length >= GIPHY_LIMIT) break;
  }

  return results;
}

async function fetchLiveGiphyGifs(
  apiKey: string,
  query: string
): Promise<GifResult[]> {
  const endpoint = query ? 'search' : 'trending';
  const params = new URLSearchParams({
    api_key: apiKey,
    rating: GIPHY_RATING,
    limit: String(GIPHY_LIMIT),
  });
  if (query && endpoint === 'search') {
    params.set('q', query);
  }

  const response = await fetch(`${GIPHY_API_BASE}/${endpoint}?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    throw new Error(`GIPHY API returned ${response.status}`);
  }

  const payload: unknown = await response.json();
  return mapGiphyApiResults(payload);
}

export async function GET(request: Request) {
  const rawQuery = new URL(request.url).searchParams.get('q') ?? '';
  const query = rawQuery.trim().slice(0, MAX_QUERY_LENGTH);
  const apiKey = process.env.GIPHY_API_KEY?.trim() ?? '';

  let results: GifResult[] = [];

  if (apiKey) {
    try {
      results = await fetchLiveGiphyGifs(apiKey, query);
    } catch {
      // Fall back to the verified local grid when GIPHY is unreachable.
      results = [];
    }
  }

  const fallback = filterFallbackGifs(query);
  if (results.length === 0) {
    results = fallback;
  } else {
    // Always include the verified built-in reaction grid alongside live
    // results so trending/mood chips stay reliable even if the API omits a
    // niche local mood like "Chai".
    const seen = new Set(results.map((gif) => gif.id));
    for (const gif of fallback) {
      if (seen.has(gif.id)) continue;
      seen.add(gif.id);
      results.push(gif);
    }
  }

  return NextResponse.json(results, {
    status: 200,
    headers: {
      'Cache-Control': 'public, max-age=120, stale-while-revalidate=300',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
