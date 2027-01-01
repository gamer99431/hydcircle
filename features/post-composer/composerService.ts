import { DEFAULT_CITY } from '@/lib/constants';
import { extractHashtags, extractMentions } from '@/lib/feed-utils';
import {
  normalizeContentType, probeVideoDurationSec, STORAGE_BUCKET, uploadHydCircleMedia,
  validateMediaFile, validateVideoDuration,
} from '@/lib/media';
import { MAX_POST_MEDIA_ITEMS, resolvePostFrameAspect } from '@/lib/post-media';
import { supabase } from '@/lib/supabase';
import type { PostMediaItem } from '@/lib/types';
import type { ComposerSession, ComposerState, FeedPost, MediaAttachment, PostAudience } from './types';

export async function prepareMedia(files: File[]): Promise<MediaAttachment[]> {
  const media: MediaAttachment[] = [];
  for (const file of files) {
    const check = validateMediaFile(file, file.name);
    if (!check.ok) throw new Error(check.error);
    const video = check.contentType.startsWith('video/');
    if (!video && !check.contentType.startsWith('image/')) {
      throw new Error('Choose a photo or video.');
    }
    let durationSec: number | undefined;
    if (video) {
      const duration = validateVideoDuration(await probeVideoDurationSec(file));
      if (!duration.ok) throw new Error(duration.error);
      durationSec = duration.durationSec;
    }
    media.push({ file, type: video ? 'video' : 'image', durationSec });
  }
  return media;
}

// Client-only preview handoff across App Router navigation. Blob URLs belong
// to the current document and must never be saved in Supabase.
let publication: { audience: PostAudience; previewPost?: FeedPost } | null = null;
export function takePublication() {
  const result = publication;
  publication = null;
  return result;
}

export async function publishPost(draft: ComposerState, session: ComposerSession) {
  const { userId, city, preview } = session;
  if (draft.media.length > MAX_POST_MEDIA_ITEMS) throw new Error("You can't select more than 10 media files.");
  const uploaded: string[] = [];
  async function upload(file: File) {
    if (preview) {
      return { url: URL.createObjectURL(file), contentType: normalizeContentType(file.type, file.name) };
    }
    const result = await uploadHydCircleMedia({
      file, filename: file.name, folder: 'posts', userId,
      // Video metadata was checked before the preview was added.
      skipDurationCheck: true,
    });
    const path = new URL(result.url).pathname.split(`/public/${STORAGE_BUCKET}/`)[1];
    if (path) uploaded.push(decodeURIComponent(path));
    return result;
  }

  try {
    let gif = draft.gif ? { url: draft.gif, contentType: 'image/gif' } : null;
    if (gif && !preview) {
      try {
        const response = await fetch(gif.url);
        if (response.ok) {
          const blob = await response.blob();
          if (['image/gif', 'image/webp'].includes(blob.type)) {
            gif = await upload(
              new File([blob], `animation.${blob.type.slice(6)}`, {
                type: blob.type,
              })
            );
          }
        }
      } catch {
        // Keep the verified HTTPS GIF URL directly if cross-origin fetch fails.
      }
    }
    const voice = draft.voice ? await upload(draft.voice) : null;
    const media: PostMediaItem[] = [];
    for (const item of draft.media) {
      const { url, contentType } = await upload(item.file);
      media.push({
        type: item.type,
        url,
        mime_type: contentType,
        ...(item.durationSec !== undefined ? { duration_sec: item.durationSec } : {}),
      });
    }
    const aspect = resolvePostFrameAspect(media);
    const content = draft.content.trim();
    const first = media[0];
    const post = {
      city_slug: city,
      audience: draft.audience,
      content,
      post_type: first?.type ?? (voice ? 'voice' : gif ? 'gif' : 'text'),
      media_url: first?.url ?? voice?.url ?? gif?.url ?? null,
      media_type: first?.mime_type ?? voice?.contentType ?? gif?.contentType ?? null,
      media_items: media.map(item => ({ ...item, aspect })),
      // Keep legacy single-attachment rendering; preserve extras on mixed posts.
      payload: {
        voice_url: first ? voice?.url : undefined,
        gif_url: first || voice ? gif?.url : undefined,
        duration_sec: first?.type === 'video' ? first.duration_sec : undefined,
      },
      hashtags: extractHashtags(content),
      mentions: extractMentions(content),
      tagged_circle_id: draft.circle?.id ?? null,
    };
    const ids = draft.people.map(person => person.id);
    if (preview) {
      const now = new Date().toISOString();
      const previewPost: FeedPost = {
        ...post, id: crypto.randomUUID(), author_id: userId, created_at: now, updated_at: now,
        is_pinned: false, visibility: draft.audience === 'following' ? 'private' : 'public',
        tagged_circle: draft.circle,
        post_user_tags: ids.map(tagged_user_id => ({ tagged_user_id })),
      };
      publication = { audience: draft.audience, previewPost };
      return;
    }
    const { error } = await supabase.rpc('publish_tagged_post', {
      p_post: post, p_tagged_user_ids: ids,
    });
    // A lost response may mean the transaction committed. Don't delete its files.
    if (error && !error.code) uploaded.length = 0;
    if (error) throw new Error(error.message);
    publication = { audience: draft.audience };
  } catch (error) {
    if (uploaded.length) await supabase.storage.from(STORAGE_BUCKET).remove(uploaded);
    throw error;
  }
}

export async function fetchFeedPosts(scope: 'public' | 'private' | 'own', userId: string, city = DEFAULT_CITY) {
  function query(legacy: boolean) {
    const columns = legacy ? '*' : '*,post_user_tags(tagged_user_id),tagged_circle:circles!tagged_circle_id(id,name,description)';
    const posts = supabase.from('posts').select(columns);
    if (scope === 'own' && !legacy) {
      posts.order('is_pinned', { ascending: false }).order('pinned_at', { ascending: false });
    }
    posts.order('created_at', { ascending: false }).order('id', { ascending: false }).limit(120);
    if (scope === 'own') posts.eq('author_id', userId);
    else if (scope === 'public') posts.eq('visibility', 'public').eq('city_slug', city);
    else if (legacy) posts.eq('visibility', 'private');
    else posts.or('visibility.eq.private,audience.eq.both');
    return posts.overrideTypes<FeedPost[], { merge: false }>();
  }
  const result = await query(false);
  // Keep existing feeds available while PostgREST refreshes its schema cache.
  return result.error && ['PGRST200', '42703'].includes(result.error.code) ? await query(true) : result;
}
