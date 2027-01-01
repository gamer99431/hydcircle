import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as defaultSupabase } from '@/lib/supabase';
import {
  isValidChatLabelId,
  isValidChatThemeId,
} from './chatExperienceUtils';
import {
  CHAT_PREFS_STORAGE_KEY,
  MESSAGE_REACTIONS_STORAGE_KEY,
  type ChatStorageLike,
  type ChatThreadPreference,
  type MessageReaction,
} from './types';

function resolveStorage(
  storage?: ChatStorageLike | null
): ChatStorageLike | null {
  if (storage) return storage;
  if (typeof window !== 'undefined') {
    try {
      if (window.localStorage) return window.localStorage;
    } catch {
      return null;
    }
  }
  return null;
}

interface DbThreadPreferenceRow {
  user_id: string;
  conversation_id: string;
  is_pinned: boolean;
  is_muted: boolean;
  is_marked_unread: boolean;
  chat_theme: string;
  label: string | null;
  is_restricted: boolean;
  is_locked: boolean;
  is_blocked: boolean;
  deleted_at: string | null;
  updated_at: string;
}

interface DbMessageReactionRow {
  id: string;
  conversation_id: string;
  message_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

function normalizePreference(raw: unknown): ChatThreadPreference | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  const userId = String(
    candidate.userId ?? candidate.user_id ?? ''
  ).trim();
  const conversationId = String(
    candidate.conversationId ?? candidate.conversation_id ?? ''
  ).trim();
  if (!conversationId) return null;

  const rawTheme = candidate.chatTheme ?? candidate.chat_theme;
  const rawLabel = candidate.label;
  const rawDeleted = candidate.deletedAt ?? candidate.deleted_at;

  return {
    userId,
    conversationId,
    isPinned: Boolean(candidate.isPinned ?? candidate.is_pinned),
    isMuted: Boolean(candidate.isMuted ?? candidate.is_muted),
    isMarkedUnread: Boolean(
      candidate.isMarkedUnread ?? candidate.is_marked_unread
    ),
    chatTheme: isValidChatThemeId(rawTheme) ? rawTheme : 'default',
    label: isValidChatLabelId(rawLabel) ? rawLabel : null,
    isRestricted: Boolean(candidate.isRestricted ?? candidate.is_restricted),
    isLocked: Boolean(candidate.isLocked ?? candidate.is_locked),
    isBlocked: Boolean(candidate.isBlocked ?? candidate.is_blocked),
    deletedAt: typeof rawDeleted === 'string' && rawDeleted ? rawDeleted : null,
    updatedAt:
      typeof (candidate.updatedAt ?? candidate.updated_at) === 'string'
        ? String(candidate.updatedAt ?? candidate.updated_at)
        : new Date().toISOString(),
  };
}

function toDbPreferenceRow(pref: ChatThreadPreference): DbThreadPreferenceRow {
  return {
    user_id: pref.userId,
    conversation_id: pref.conversationId,
    is_pinned: pref.isPinned,
    is_muted: pref.isMuted,
    is_marked_unread: pref.isMarkedUnread,
    chat_theme: pref.chatTheme,
    label: pref.label,
    is_restricted: pref.isRestricted,
    is_locked: pref.isLocked,
    is_blocked: pref.isBlocked,
    deleted_at: pref.deletedAt,
    updated_at: pref.updatedAt,
  };
}

function normalizeReaction(raw: unknown): MessageReaction | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  const conversationId = String(
    candidate.conversationId ?? candidate.conversation_id ?? ''
  ).trim();
  const messageId = String(
    candidate.messageId ?? candidate.message_id ?? ''
  ).trim();
  const userId = String(candidate.userId ?? candidate.user_id ?? '').trim();
  const emoji = String(candidate.emoji ?? '').trim();
  if (!messageId || !userId || !emoji || emoji.length > 16) return null;

  return {
    id:
      typeof candidate.id === 'string' && candidate.id.trim()
        ? candidate.id.trim()
        : `${messageId}:${userId}:${emoji}`,
    conversationId,
    messageId,
    userId,
    emoji,
    createdAt:
      typeof (candidate.createdAt ?? candidate.created_at) === 'string'
        ? String(candidate.createdAt ?? candidate.created_at)
        : new Date().toISOString(),
  };
}

export function readLocalChatPreferences(
  storage?: ChatStorageLike | null,
  userId?: string | null
): Record<string, ChatThreadPreference> {
  const target = resolveStorage(storage);
  if (!target) return {};
  try {
    const raw = target.getItem(CHAT_PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    const result: Record<string, ChatThreadPreference> = {};
    const cleanUid = (userId ?? '').trim();

    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        const norm = normalizePreference(item);
        if (!norm) continue;
        if (cleanUid && norm.userId && norm.userId !== cleanUid) continue;
        result[norm.conversationId] = norm;
      }
      return result;
    }

    if (parsed && typeof parsed === 'object') {
      for (const value of Object.values(parsed as Record<string, unknown>)) {
        const norm = normalizePreference(value);
        if (!norm) continue;
        if (cleanUid && norm.userId && norm.userId !== cleanUid) continue;
        result[norm.conversationId] = norm;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function writeLocalChatPreferences(
  preferences: Record<string, ChatThreadPreference>,
  storage?: ChatStorageLike | null
): boolean {
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    target.setItem(CHAT_PREFS_STORAGE_KEY, JSON.stringify(preferences));
    return true;
  } catch {
    return false;
  }
}

export function readLocalMessageReactions(
  storage?: ChatStorageLike | null
): MessageReaction[] {
  const target = resolveStorage(storage);
  if (!target) return [];
  try {
    const raw = target.getItem(MESSAGE_REACTIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const deduped = new Map<string, MessageReaction>();
    for (const item of parsed) {
      const norm = normalizeReaction(item);
      if (!norm) continue;
      deduped.set(`${norm.messageId}:${norm.userId}:${norm.emoji}`, norm);
    }
    return Array.from(deduped.values());
  } catch {
    return [];
  }
}

export function writeLocalMessageReactions(
  reactions: readonly MessageReaction[],
  storage?: ChatStorageLike | null
): boolean {
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    const deduped = new Map<string, MessageReaction>();
    for (const item of reactions) {
      const norm = normalizeReaction(item);
      if (!norm) continue;
      deduped.set(`${norm.messageId}:${norm.userId}:${norm.emoji}`, norm);
    }
    target.setItem(
      MESSAGE_REACTIONS_STORAGE_KEY,
      JSON.stringify(Array.from(deduped.values()))
    );
    return true;
  } catch {
    return false;
  }
}

export async function fetchChatThreadPreferences(options: {
  userId?: string | null;
  supabaseClient?: Pick<SupabaseClient, 'from'>;
  storage?: ChatStorageLike | null;
  isLocalPreview?: boolean;
} = {}): Promise<Record<string, ChatThreadPreference>> {
  const {
    userId = null,
    supabaseClient = defaultSupabase,
    storage,
    isLocalPreview = false,
  } = options;

  const cleanUserId = (userId ?? '').trim();
  const merged = readLocalChatPreferences(storage, cleanUserId);

  if (!cleanUserId || isLocalPreview) {
    return merged;
  }

  try {
    const { data, error } = await supabaseClient
      .from('chat_thread_preferences')
      .select('*')
      .eq('user_id', cleanUserId)
      .order('updated_at', { ascending: false });

    if (error || !Array.isArray(data)) {
      return merged;
    }

    for (const row of data as DbThreadPreferenceRow[]) {
      const norm = normalizePreference(row);
      if (!norm) continue;
      const localExisting = merged[norm.conversationId];
      if (
        !localExisting ||
        Date.parse(norm.updatedAt) >= Date.parse(localExisting.updatedAt)
      ) {
        merged[norm.conversationId] = norm;
      }
    }

    writeLocalChatPreferences(merged, storage);
  } catch {
    // Keep local fallback preferences when offline.
  }

  return merged;
}

export async function upsertChatThreadPreference(options: {
  preference: ChatThreadPreference;
  supabaseClient?: Pick<SupabaseClient, 'from'>;
  storage?: ChatStorageLike | null;
  isLocalPreview?: boolean;
}): Promise<boolean> {
  const {
    preference,
    supabaseClient = defaultSupabase,
    storage,
    isLocalPreview = false,
  } = options;

  const current = readLocalChatPreferences(storage);
  current[preference.conversationId] = preference;
  writeLocalChatPreferences(current, storage);

  if (!preference.userId || isLocalPreview) {
    return false;
  }

  try {
    const { error } = await supabaseClient
      .from('chat_thread_preferences')
      .upsert(toDbPreferenceRow(preference), {
        onConflict: 'user_id,conversation_id',
      });
    return !error;
  } catch {
    return false;
  }
}

export async function fetchConversationReactions(options: {
  conversationId?: string | null;
  supabaseClient?: Pick<SupabaseClient, 'from'>;
  storage?: ChatStorageLike | null;
  isLocalPreview?: boolean;
} = {}): Promise<MessageReaction[]> {
  const {
    conversationId = null,
    supabaseClient = defaultSupabase,
    storage,
    isLocalPreview = false,
  } = options;

  const localAll = readLocalMessageReactions(storage);
  const cleanConvId = (conversationId ?? '').trim();

  if (!cleanConvId || isLocalPreview) {
    return cleanConvId
      ? localAll.filter((r) => r.conversationId === cleanConvId)
      : localAll;
  }

  try {
    const { data, error } = await supabaseClient
      .from('message_reactions')
      .select('*')
      .eq('conversation_id', cleanConvId)
      .order('created_at', { ascending: true });

    if (error || !Array.isArray(data)) {
      return localAll.filter((r) => r.conversationId === cleanConvId);
    }

    const remoteNormalized: MessageReaction[] = [];
    for (const row of data as DbMessageReactionRow[]) {
      const norm = normalizeReaction(row);
      if (norm) remoteNormalized.push(norm);
    }

    // Replace stored reactions for this conversation with merged remote + other conversations.
    const otherConversations = localAll.filter(
      (r) => r.conversationId !== cleanConvId
    );
    const combined = [...otherConversations, ...remoteNormalized];
    writeLocalMessageReactions(combined, storage);
    return remoteNormalized;
  } catch {
    return localAll.filter((r) => r.conversationId === cleanConvId);
  }
}

export async function persistMessageReactionToggle(options: {
  reaction: MessageReaction;
  action: 'added' | 'removed';
  supabaseClient?: Pick<SupabaseClient, 'from'>;
  storage?: ChatStorageLike | null;
  isLocalPreview?: boolean;
}): Promise<boolean> {
  const {
    reaction,
    action,
    supabaseClient = defaultSupabase,
    storage,
    isLocalPreview = false,
  } = options;

  const localAll = readLocalMessageReactions(storage);
  const filtered = localAll.filter(
    (r) =>
      !(
        r.messageId === reaction.messageId &&
        r.userId === reaction.userId &&
        r.emoji === reaction.emoji
      )
  );
  const updated = action === 'added' ? [...filtered, reaction] : filtered;
  writeLocalMessageReactions(updated, storage);

  if (!reaction.userId || isLocalPreview) {
    return false;
  }

  try {
    if (action === 'added') {
      const { error } = await supabaseClient.from('message_reactions').upsert(
        {
          id: reaction.id,
          conversation_id: reaction.conversationId,
          message_id: reaction.messageId,
          user_id: reaction.userId,
          emoji: reaction.emoji,
          created_at: reaction.createdAt,
        },
        { onConflict: 'message_id,user_id,emoji' }
      );
      return !error;
    }

    const { error } = await supabaseClient
      .from('message_reactions')
      .delete()
      .eq('message_id', reaction.messageId)
      .eq('user_id', reaction.userId)
      .eq('emoji', reaction.emoji);
    return !error;
  } catch {
    return false;
  }
}
