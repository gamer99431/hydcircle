import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { ProfileCounts } from '@/lib/types';
import type { ProfilePost } from './types';

// The shared feed and follows snapshots are paginated; never infer 10K from
// their page lengths when the exact profile counts are available.
export function useProfileCounts(id: string, preview: boolean, local: ProfileCounts) {
  const [counts, setCounts] = useState<ProfileCounts>();
  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    void supabase.rpc('get_profile_counts', { target_uid: id })
      .abortSignal(controller.signal).then(({ data }) => {
        const row = Array.isArray(data) ? data[0] : data;
        if (row && !controller.signal.aborted) {
          setCounts({
            posts_count: Number(row.posts_count),
            followers_count: Number(row.followers_count),
            following_count: Number(row.following_count),
          });
        }
      });
    return () => controller.abort();
  }, [id, preview, local.posts_count, local.followers_count, local.following_count]);
  return counts ?? local;
}

export async function loadProfileHistory(author: string, following: boolean, signal: AbortSignal) {
  async function query(legacy: boolean) {
    const fields = legacy ? '*' : '*,post_user_tags(tagged_user_id),tagged_circle:circles!tagged_circle_id(id,name,description)';
    const request = following
      ? supabase.from('posts').select(fields).eq('author_id', author).eq('visibility', 'private')
      : legacy
        ? supabase.from('posts').select('*').eq('author_id', author).eq('visibility', 'public')
        : supabase.rpc('profile_public_posts', { author }).select(fields);
    if (!legacy) request.order('is_pinned', { ascending: false }).order('pinned_at', { ascending: false });
    return request.order('created_at', { ascending: false }).order('id', { ascending: false })
      .limit(120).abortSignal(signal).overrideTypes<ProfilePost[], { merge: false }>();
  }
  const result = await query(false);
  return result.error && ['42703', 'PGRST200', 'PGRST202'].includes(result.error.code) ? query(true) : result;
}
