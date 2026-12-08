import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Profile } from './types';

function buildCleanUsername(raw: string, fallbackId: string): string {
  const base = raw
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .toLowerCase();
  if (base.length >= 3) return base.slice(0, 24);
  return `hyd_${fallbackId.slice(0, 6)}`;
}

/**
 * Ensures an authenticated Supabase Auth user always has a matching row in `public.profiles`.
 * Fixes the case where an account was created before the schema was applied or while email
 * confirmation was enabled (so `auth.users` exists without a `profiles` row).
 */
export async function ensureUserProfile(user: User): Promise<Profile | null> {
  const { data: existing } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (existing) return existing as Profile;

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const emailPrefix = (user.email ?? '').split('@')[0] || 'member';
  const rawFullName =
    typeof meta.full_name === 'string' && meta.full_name.trim()
      ? meta.full_name.trim()
      : emailPrefix;
  const baseUsername = buildCleanUsername(
    typeof meta.username === 'string' && meta.username.trim()
      ? meta.username
      : emailPrefix,
    user.id
  );

  // Try base username first; if taken by another user, suffix with short uid
  for (const candidate of [baseUsername, `${baseUsername}_${user.id.slice(0, 4)}`]) {
    const { data: created, error } = await supabase
      .from('profiles')
      .upsert({
        id: user.id,
        full_name: rawFullName,
        username: candidate,
        avatar_emoji: '🦊',
        interests: ['food', 'tech'],
        presence: 'online',
        account_privacy: 'public',
        dm_policy: 'requests',
      })
      .select('*')
      .single();

    if (!error && created) {
      return created as Profile;
    }
  }

  return null;
}
