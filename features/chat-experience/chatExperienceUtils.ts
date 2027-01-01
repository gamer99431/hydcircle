import {
  CHAT_LABELS,
  CHAT_THEMES,
  DOUBLE_TAP_HEART_EMOJI,
  MESSAGE_REACTION_EMOJIS,
  type AggregatedMessageReaction,
  type ChatLabelId,
  type ChatThemeId,
  type ChatThemeMeta,
  type ChatThreadPreference,
  type InboxPeerCandidate,
  type InboxThreadItem,
  type MessageReaction,
} from './types';

export const CHAT_SEARCH_DEBOUNCE_MS = 220;
export const LONG_PRESS_DURATION_MS = 420;
export const LONG_PRESS_MOVE_THRESHOLD_PX = 10;
export const DOUBLE_TAP_WINDOW_MS = 300;
export const LOCKED_CHAT_PREVIEW_TEXT = 'Locked chat';

const VALID_THEME_IDS = new Set<string>(CHAT_THEMES.map((t) => t.id));
const VALID_LABELS = new Set<string>(CHAT_LABELS);

export function isValidChatThemeId(value: unknown): value is ChatThemeId {
  return typeof value === 'string' && VALID_THEME_IDS.has(value);
}

export function isValidChatLabelId(value: unknown): value is ChatLabelId {
  return typeof value === 'string' && VALID_LABELS.has(value);
}

export function getChatThemeMeta(themeId?: string | null): ChatThemeMeta {
  const found = CHAT_THEMES.find((t) => t.id === themeId);
  return found ?? CHAT_THEMES[0];
}

export function createDefaultThreadPreference(
  userId: string,
  conversationId: string,
  nowIso = new Date().toISOString()
): ChatThreadPreference {
  return {
    userId,
    conversationId,
    isPinned: false,
    isMuted: false,
    isMarkedUnread: false,
    chatTheme: 'default',
    label: null,
    isRestricted: false,
    isLocked: false,
    isBlocked: false,
    deletedAt: null,
    updatedAt: nowIso,
  };
}

export function mergeThreadWithPreference(
  thread: InboxThreadItem,
  pref?: Partial<ChatThreadPreference> | null
): InboxThreadItem {
  if (!pref) {
    return {
      ...thread,
      isPinned: Boolean(thread.isPinned),
      isMuted: Boolean(thread.isMuted),
      isMarkedUnread: Boolean(thread.isMarkedUnread),
      chatTheme: isValidChatThemeId(thread.chatTheme)
        ? thread.chatTheme
        : 'default',
      label: isValidChatLabelId(thread.label) ? thread.label : null,
      isRestricted: Boolean(thread.isRestricted),
      isLocked: Boolean(thread.isLocked),
      isBlocked: Boolean(thread.isBlocked),
      deletedAt: thread.deletedAt ?? null,
    };
  }

  return {
    ...thread,
    isPinned: pref.isPinned ?? Boolean(thread.isPinned),
    isMuted: pref.isMuted ?? Boolean(thread.isMuted),
    isMarkedUnread: pref.isMarkedUnread ?? Boolean(thread.isMarkedUnread),
    chatTheme: isValidChatThemeId(pref.chatTheme)
      ? pref.chatTheme
      : isValidChatThemeId(thread.chatTheme)
        ? thread.chatTheme
        : 'default',
    label:
      pref.label !== undefined
        ? isValidChatLabelId(pref.label)
          ? pref.label
          : null
        : isValidChatLabelId(thread.label)
          ? thread.label
          : null,
    isRestricted: pref.isRestricted ?? Boolean(thread.isRestricted),
    isLocked: pref.isLocked ?? Boolean(thread.isLocked),
    isBlocked: pref.isBlocked ?? Boolean(thread.isBlocked),
    deletedAt:
      pref.deletedAt !== undefined ? pref.deletedAt : (thread.deletedAt ?? null),
  };
}

export function getInboxPreviewText(
  thread: Pick<InboxThreadItem, 'lastMessageText' | 'isLocked'>
): string {
  if (thread.isLocked) {
    return LOCKED_CHAT_PREVIEW_TEXT;
  }
  const clean = (thread.lastMessageText ?? '').trim();
  return clean || 'Start conversation';
}

export function hasThreadUnreadDot(
  thread: Pick<InboxThreadItem, 'unreadCount' | 'isMarkedUnread'>
): boolean {
  return Boolean(thread.isMarkedUnread) || (thread.unreadCount ?? 0) > 0;
}

export function sortInboxThreads(
  threads: readonly InboxThreadItem[]
): InboxThreadItem[] {
  return [...threads].sort((a, b) => {
    const pinA = Boolean(a.isPinned);
    const pinB = Boolean(b.isPinned);
    if (pinA !== pinB) return pinA ? -1 : 1;
    const diff = (b.lastActivityMs || 0) - (a.lastActivityMs || 0);
    if (diff !== 0) return diff;
    return a.conversationId.localeCompare(b.conversationId);
  });
}

export function partitionAndSortInboxThreads(
  threads: readonly InboxThreadItem[],
  preferencesByConversationId: Record<
    string,
    Partial<ChatThreadPreference> | undefined
  > = {}
): {
  activeThreads: InboxThreadItem[];
  restrictedThreads: InboxThreadItem[];
} {
  const active: InboxThreadItem[] = [];
  const restricted: InboxThreadItem[] = [];

  for (const raw of threads) {
    const merged = mergeThreadWithPreference(
      raw,
      preferencesByConversationId[raw.conversationId]
    );
    if (merged.deletedAt) continue;
    if (merged.isBlocked) continue;

    if (merged.isRestricted || merged.isIncomingRequest) {
      restricted.push(merged);
    } else {
      active.push(merged);
    }
  }

  return {
    activeThreads: sortInboxThreads(active),
    restrictedThreads: sortInboxThreads(restricted),
  };
}

export function filterInboxThreadsAndUsers(input: {
  threads: readonly InboxThreadItem[];
  users?: readonly InboxPeerCandidate[];
  query: string;
  currentUserId?: string;
  blockedUserIds?: ReadonlySet<string>;
}): {
  matchedThreads: InboxThreadItem[];
  matchedUsers: InboxPeerCandidate[];
} {
  const {
    threads,
    users = [],
    query,
    currentUserId = '',
    blockedUserIds,
  } = input;

  const normalized = query.trim().toLowerCase().replace(/^@+/, '');
  if (!normalized) {
    return {
      matchedThreads: [...threads],
      matchedUsers: [],
    };
  }

  const matchedThreads = threads.filter((thread) => {
    const handle = thread.username.toLowerCase();
    const display = (thread.displayName ?? '').toLowerCase();
    const label = (thread.label ?? '').toLowerCase();
    const preview = getInboxPreviewText(thread).toLowerCase();
    return (
      handle.includes(normalized) ||
      display.includes(normalized) ||
      label.includes(normalized) ||
      preview.includes(normalized)
    );
  });

  const existingPartnerIds = new Set<string>(
    threads.map((thread) => thread.partnerId)
  );

  const matchedUsers = users.filter((candidate) => {
    if (!candidate.id || candidate.id === currentUserId) return false;
    if (blockedUserIds?.has(candidate.id)) return false;
    if (existingPartnerIds.has(candidate.id)) return false;

    const handle = candidate.username.toLowerCase();
    const display = (candidate.displayName ?? '').toLowerCase();
    const bio = (candidate.bio ?? '').toLowerCase();
    return (
      handle.includes(normalized) ||
      display.includes(normalized) ||
      bio.includes(normalized)
    );
  });

  return { matchedThreads, matchedUsers };
}

export function aggregateMessageReactions(
  reactions: readonly MessageReaction[],
  currentUserId: string
): AggregatedMessageReaction[] {
  if (reactions.length === 0) return [];

  const trayOrder = new Map<string, number>(
    MESSAGE_REACTION_EMOJIS.map((emoji, index) => [emoji, index])
  );
  const byEmoji = new Map<string, Set<string>>();
  const firstSeen = new Map<string, number>();

  reactions.forEach((reaction, idx) => {
    const emoji = (reaction.emoji ?? '').trim();
    const uid = (reaction.userId ?? '').trim();
    if (!emoji || !uid) return;
    let usersSet = byEmoji.get(emoji);
    if (!usersSet) {
      usersSet = new Set<string>();
      byEmoji.set(emoji, usersSet);
      firstSeen.set(emoji, idx);
    }
    usersSet.add(uid);
  });

  const aggregated: AggregatedMessageReaction[] = [];
  for (const [emoji, usersSet] of byEmoji.entries()) {
    const userIds = Array.from(usersSet);
    aggregated.push({
      emoji,
      count: userIds.length,
      reactedByMe: Boolean(currentUserId) && usersSet.has(currentUserId),
      userIds,
    });
  }

  aggregated.sort((a, b) => {
    const orderA = trayOrder.get(a.emoji) ?? 999;
    const orderB = trayOrder.get(b.emoji) ?? 999;
    if (orderA !== orderB) return orderA - orderB;
    return (firstSeen.get(a.emoji) ?? 0) - (firstSeen.get(b.emoji) ?? 0);
  });

  return aggregated;
}

export function formatReactionPillLabel(
  item: Pick<AggregatedMessageReaction, 'emoji' | 'count'>
): string {
  return item.count > 1 ? `${item.emoji} ${item.count}` : item.emoji;
}

export function toggleMessageReactionInList(
  reactions: readonly MessageReaction[],
  input: {
    conversationId: string;
    messageId: string;
    userId: string;
    emoji?: string;
    id?: string;
    nowIso?: string;
  }
): {
  nextReactions: MessageReaction[];
  action: 'added' | 'removed';
  record: MessageReaction;
} {
  const emoji = (input.emoji ?? DOUBLE_TAP_HEART_EMOJI).trim();
  const nowIso = input.nowIso ?? new Date().toISOString();
  const existingIndex = reactions.findIndex(
    (r) =>
      r.messageId === input.messageId &&
      r.userId === input.userId &&
      r.emoji === emoji
  );

  if (existingIndex >= 0) {
    const removed = reactions[existingIndex];
    const nextReactions = reactions.filter((_, idx) => idx !== existingIndex);
    return {
      nextReactions,
      action: 'removed',
      record: removed,
    };
  }

  const created: MessageReaction = {
    id:
      input.id ??
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `rx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
    conversationId: input.conversationId,
    messageId: input.messageId,
    userId: input.userId,
    emoji,
    createdAt: nowIso,
  };

  return {
    nextReactions: [...reactions, created],
    action: 'added',
    record: created,
  };
}
