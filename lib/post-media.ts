import type { Post, PostMediaAspect, PostMediaItem } from './types';

export const MAX_POST_MEDIA_ITEMS = 10;

export function validateMultiMediaBatch(
  existingCount: number,
  incomingCount: number
): { ok: true; total: number } | { ok: false; error: string } {
  if (incomingCount <= 0) {
    return { ok: false, error: 'Select at least 1 photo or video.' };
  }
  const total = existingCount + incomingCount;
  if (total > MAX_POST_MEDIA_ITEMS) {
    return {
      ok: false,
      error: `You can attach up to ${MAX_POST_MEDIA_ITEMS} photos or videos per post.`,
    };
  }
  return { ok: true, total };
}

/**
 * Resolves the Instagram-style feed frame aspect ratio:
 * - Multi-item (`2..10` photos/videos): uniform `'1:1'` square carousel (`aspect-square`).
 * - Single photo (`1` image): `'9:16'` vertical portrait framing (unless explicitly `'1:1'`).
 * - Single video (`1` video): `'9:16'` vertical video framing (unless explicitly `'1:1'`).
 */
export function resolvePostFrameAspect(
  items: readonly PostMediaItem[]
): PostMediaAspect {
  if (items.length >= 2) {
    return '1:1';
  }
  if (items.length === 1) {
    return items[0].aspect === '1:1' ? '1:1' : '9:16';
  }
  return '1:1';
}

/**
 * Normalizes `post.media_items` while keeping 100% backward compatibility
 * with legacy single `media_url` / `media_type` / `post_type` rows.
 */
export function normalizePostMediaItems(
  post: Pick<Post, 'post_type' | 'media_url' | 'media_type' | 'media_items'>
): PostMediaItem[] {
  if (Array.isArray(post.media_items) && post.media_items.length > 0) {
    const valid = post.media_items
      .filter(
        (item): item is PostMediaItem =>
          Boolean(item) &&
          typeof item.url === 'string' &&
          item.url.trim().length > 0 &&
          (item.type === 'image' || item.type === 'video')
      )
      .slice(0, MAX_POST_MEDIA_ITEMS);
    if (valid.length > 0) return valid;
  }

  if (
    post.media_url &&
    (post.post_type === 'image' || post.post_type === 'video')
  ) {
    const isVideo =
      post.post_type === 'video' || Boolean(post.media_type?.startsWith('video/'));
    return [
      {
        url: post.media_url,
        type: isVideo ? 'video' : 'image',
        aspect: '9:16',
        mime_type: post.media_type ?? undefined,
      },
    ];
  }

  return [];
}
